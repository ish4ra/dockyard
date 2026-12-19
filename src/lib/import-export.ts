import { createId, db, type DockyardDB, getSettings } from '@/lib/db';
import {
  getBrowserApi,
  isRestorableUrl,
  requestOptionalApiPermission,
} from '@/lib/browser-api';
import { buildSavedSession, isValidSessionObject, saveSessionValidated } from '@/lib/sessions';
import { APP_VERSION } from '@/lib/version';
import type {
  BookmarkCollection,
  BookmarkItem,
  DockyardFullBackupEnvelope,
  DockyardSessionExportEnvelope,
  SavedSession,
  SavedWindow,
  UtilityWidget,
  Workspace,
} from '@/types/schema';

export function exportSessionsToJson(sessions: SavedSession[]): string {
  const envelope: DockyardSessionExportEnvelope = {
    format: 'dockyard-session',
    version: 1,
    exportedAt: Date.now(),
    appVersion: APP_VERSION,
    sessions: sessions.filter((s) => !s.deletedAt),
  };
  return JSON.stringify(envelope, null, 2);
}

export function exportSessionToMarkdown(session: SavedSession): string {
  const lines: string[] = [
    `# ${session.name}`,
    `> Exported from Dockyard · ${new Date(session.createdAt).toLocaleString()} · ${session.tabCount} tabs across ${session.windowCount} window(s)`,
    '',
  ];

  session.windows.forEach((win, idx) => {
    lines.push(`## Window ${idx + 1}`);
    const groupMap = new Map(win.tabGroups.map((g) => [g.id, g.title || 'Group']));
    for (const tab of win.tabs) {
      const prefix = tab.pinned ? '📌 ' : '';
      const groupTag = tab.groupId !== undefined ? ` \`[${groupMap.get(tab.groupId) ?? 'Group'}]\`` : '';
      lines.push(`- ${prefix}[${tab.title.replace(/\]/g, '\\]')}](${tab.url})${groupTag}`);
    }
    lines.push('');
  });

  return lines.join('\n');
}

export async function exportFullBackupToJson(database: DockyardDB = db): Promise<string> {
  const [workspaces, collections, widgets, sessions, devices, settings] = await Promise.all([
    database.workspaces.orderBy('order').toArray(),
    database.collections.orderBy('order').toArray(),
    database.widgets.orderBy('order').toArray(),
    database.sessions.orderBy('createdAt').reverse().toArray(),
    database.devices.toArray(),
    getSettings(database),
  ]);

  // Strip sync credentials from plain backup exports for safety
  const safeSettings = {
    ...settings,
    sync: {
      ...settings.sync,
      githubGist: { ...settings.sync.githubGist, token: '' },
      webdav: { ...settings.sync.webdav, password: '' },
      googleDrive: { ...settings.sync.googleDrive, accessToken: '' },
    },
  };

  const envelope: DockyardFullBackupEnvelope = {
    format: 'dockyard-backup',
    version: 2,
    exportedAt: Date.now(),
    appVersion: APP_VERSION,
    workspaces,
    collections,
    widgets,
    sessions,
    devices,
    settings: safeSettings,
  };

  return JSON.stringify(envelope, null, 2);
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function exportBookmarksToNetscapeHtml(database: DockyardDB = db): Promise<string> {
  const workspaces = (await database.workspaces.orderBy('order').toArray()).filter((w) => !w.deletedAt);
  const collections = (await database.collections.orderBy('order').toArray()).filter((c) => !c.deletedAt);

  const lines: string[] = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<!-- Exported by Dockyard -->',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Dockyard Bookmarks</TITLE>',
    '<H1>Dockyard Bookmarks</H1>',
    '<DL><p>',
  ];

  for (const ws of workspaces) {
    lines.push(`  <DT><H3>${escapeHtml(ws.name)}</H3>`);
    lines.push('  <DL><p>');
    const wsCols = collections.filter((c) => c.workspaceId === ws.id);
    for (const col of wsCols) {
      lines.push(`    <DT><H3>${escapeHtml(col.title)}</H3>`);
      lines.push('    <DL><p>');
      for (const bm of col.items) {
        if (bm.isDivider || bm.deletedAt) continue;
        const addDate = Math.floor((bm.createdAt || Date.now()) / 1000);
        lines.push(
          `      <DT><A HREF="${escapeHtml(bm.url)}" ADD_DATE="${addDate}">${escapeHtml(bm.title)}</A>`,
        );
      }
      lines.push('    </DL><p>');
    }
    lines.push('  </DL><p>');
  }

  lines.push('</DL><p>');
  return lines.join('\n');
}

export interface ImportSummary {
  detectedFormat:
    | 'dockyard-session'
    | 'dockyard-backup'
    | 'toby-json'
    | 'tsm-json'
    | 'netscape-html'
    | 'browser-bookmarks';
  workspacesImported: number;
  collectionsImported: number;
  bookmarksImported: number;
  bookmarksSkipped?: number;
  targetWorkspaceId?: string;
  sessionsImported: number;
  sessionsSkipped: number;
}

export async function importJsonPayload(
  rawJson: string,
  options: {
    targetWorkspaceId?: string;
    conflictStrategy?: 'merge' | 'duplicate' | 'replace';
  } = {},
  database: DockyardDB = db,
): Promise<ImportSummary> {
  const parsed = JSON.parse(rawJson) as unknown;
  const strategy = options.conflictStrategy ?? 'merge';

  // 1. Dockyard Session Export (.dockyard-session.json)
  if (
    parsed &&
    typeof parsed === 'object' &&
    (parsed as DockyardSessionExportEnvelope).format === 'dockyard-session'
  ) {
    const env = parsed as DockyardSessionExportEnvelope;
    return importDockyardSessions(env.sessions ?? [], strategy, database);
  }

  // 2. Dockyard Full Backup (.dockyard.json)
  if (
    parsed &&
    typeof parsed === 'object' &&
    (parsed as DockyardFullBackupEnvelope).format === 'dockyard-backup'
  ) {
    const env = parsed as DockyardFullBackupEnvelope;
    if (strategy === 'replace') {
      await database.transaction(
        'rw',
        [database.workspaces, database.collections, database.widgets, database.sessions],
        async () => {
          await database.workspaces.clear();
          await database.collections.clear();
          await database.widgets.clear();
          await database.sessions.clear();
        },
      );
    }

    const workspaces: Workspace[] = Array.isArray(env.workspaces) ? env.workspaces : [];
    const collections: BookmarkCollection[] = Array.isArray(env.collections) ? env.collections : [];
    const widgets: UtilityWidget[] = Array.isArray(env.widgets) ? env.widgets : [];

    if (workspaces.length) await database.workspaces.bulkPut(workspaces);
    if (collections.length) await database.collections.bulkPut(collections);
    if (widgets.length) await database.widgets.bulkPut(widgets);

    const sessionResult = await importDockyardSessions(env.sessions ?? [], strategy, database);
    const bookmarksImported = collections.reduce((acc, c) => acc + c.items.length, 0);

    return {
      detectedFormat: 'dockyard-backup',
      workspacesImported: workspaces.length,
      collectionsImported: collections.length,
      bookmarksImported,
      sessionsImported: sessionResult.sessionsImported,
      sessionsSkipped: sessionResult.sessionsSkipped,
    };
  }

  // 3. Toby JSON export ({ lists: [{ title, cards: [{ title, url, customTitle, customDescription }] }] })
  if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { lists?: unknown[] }).lists)) {
    return importTobyJson(
      parsed as {
        lists: Array<{
          title?: string;
          cards?: Array<{
            title?: string;
            url?: string;
            customTitle?: string;
            customDescription?: string;
          }>;
        }>;
      },
      options.targetWorkspaceId,
      database,
    );
  }

  // 4. Tab Session Manager (TSM) JSON export (Array of session objects with windows record)
  if (
    Array.isArray(parsed) &&
    parsed.length > 0 &&
    parsed[0] &&
    typeof parsed[0] === 'object' &&
    'windows' in (parsed[0] as Record<string, unknown>)
  ) {
    return importTsmJson(parsed as Array<Record<string, unknown>>, strategy, database);
  }

  // 5. Single raw Dockyard session object
  if (isValidSessionObject(parsed)) {
    return importDockyardSessions([parsed], strategy, database);
  }

  throw new Error(
    'Unrecognized JSON format. Supported: Dockyard Session, Dockyard Full Backup, Toby JSON, and Tab Session Manager JSON.',
  );
}

async function importDockyardSessions(
  rawSessions: SavedSession[],
  strategy: 'merge' | 'duplicate' | 'replace',
  database: DockyardDB,
): Promise<ImportSummary> {
  let sessionsImported = 0;
  let sessionsSkipped = 0;

  for (const raw of rawSessions) {
    if (!isValidSessionObject(raw)) {
      sessionsSkipped++;
      continue;
    }

    const existing = await database.sessions.get(raw.id);
    if (existing && strategy === 'merge' && existing.fingerprint === raw.fingerprint) {
      sessionsSkipped++;
      continue;
    }

    const rebuilt = await buildSavedSession({
      id: existing && strategy === 'duplicate' ? createId('ses') : raw.id,
      name: existing && strategy === 'duplicate' ? `${raw.name} (Imported)` : raw.name,
      kind: raw.kind || 'imported',
      windows: raw.windows,
      tags: raw.tags ?? [],
      notes: raw.notes,
      createdAt: raw.createdAt || Date.now(),
    });

    if (rebuilt) {
      await saveSessionValidated(rebuilt, database);
      sessionsImported++;
    } else {
      sessionsSkipped++;
    }
  }

  return {
    detectedFormat: 'dockyard-session',
    workspacesImported: 0,
    collectionsImported: 0,
    bookmarksImported: 0,
    sessionsImported,
    sessionsSkipped,
  };
}

async function importTobyJson(
  toby: {
    lists: Array<{
      title?: string;
      cards?: Array<{
        title?: string;
        url?: string;
        customTitle?: string;
        customDescription?: string;
      }>;
    }>;
  },
  targetWorkspaceId: string | undefined,
  database: DockyardDB,
): Promise<ImportSummary> {
  const now = Date.now();
  let wsId = targetWorkspaceId;
  let workspacesImported = 0;

  if (!wsId) {
    const existingWs = await database.workspaces.orderBy('order').toArray();
    const tobyWs: Workspace = {
      id: createId('ws'),
      name: 'Imported from Toby',
      icon: 'Layers',
      order: existingWs.length,
      columns: 3,
      createdAt: now,
      updatedAt: now,
    };
    await database.workspaces.put(tobyWs);
    wsId = tobyWs.id;
    workspacesImported = 1;
  }

  const existingCols = await database.collections.where('workspaceId').equals(wsId).toArray();
  let orderCursor = existingCols.length;
  let collectionsImported = 0;
  let bookmarksImported = 0;

  for (const list of toby.lists) {
    const items: BookmarkItem[] = (list.cards ?? [])
      .filter((c) => c?.url && isRestorableUrl(c.url))
      .map((c) => ({
        id: createId('bm'),
        title: (c.customTitle || c.title || c.url || 'Untitled').trim(),
        url: c.url!.trim(),
        note: c.customDescription || undefined,
        tags: ['toby'],
        createdAt: now,
      }));

    if (items.length === 0) continue;

    await database.collections.put({
      id: createId('col'),
      workspaceId: wsId,
      title: (list.title || 'Toby Collection').trim(),
      color: '#A78BFA',
      order: orderCursor++,
      displayLayout: 'list',
      iconSize: 'sm',
      tags: ['toby-import'],
      items,
      createdAt: now,
      updatedAt: now,
    });
    collectionsImported++;
    bookmarksImported += items.length;
  }

  return {
    detectedFormat: 'toby-json',
    workspacesImported,
    collectionsImported,
    bookmarksImported,
    sessionsImported: 0,
    sessionsSkipped: 0,
  };
}

async function importTsmJson(
  tsmList: Array<Record<string, unknown>>,
  strategy: 'merge' | 'duplicate' | 'replace',
  database: DockyardDB,
): Promise<ImportSummary> {
  let sessionsImported = 0;
  let sessionsSkipped = 0;

  for (const item of tsmList) {
    const rawWindowsObj = item.windows;
    if (!rawWindowsObj || typeof rawWindowsObj !== 'object') {
      sessionsSkipped++;
      continue;
    }

    const windows: SavedWindow[] = [];
    for (const winVal of Object.values(rawWindowsObj as Record<string, Record<string, unknown>>)) {
      if (!winVal || typeof winVal !== 'object') continue;
      const tabs = Object.values(winVal)
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object' && typeof (t as { url?: unknown }).url === 'string'))
        .sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0))
        .map((t, idx) => ({
          title: String(t.title || t.url || 'Untitled'),
          url: String(t.url),
          favIconUrl: typeof t.favIconUrl === 'string' ? t.favIconUrl : undefined,
          pinned: Boolean(t.pinned),
          active: Boolean(t.active),
          index: idx,
        }));

      if (tabs.length > 0) {
        windows.push({ tabGroups: [], tabs });
      }
    }

    if (windows.length === 0) {
      sessionsSkipped++;
      continue;
    }

    const createdAt = typeof item.date === 'number' ? item.date : Date.now();
    const tags = Array.isArray(item.tag) ? item.tag.map(String) : ['tsm-import'];
    const rebuilt = await buildSavedSession({
      id: strategy === 'duplicate' ? createId('ses') : typeof item.id === 'string' ? `tsm_${item.id}` : createId('ses'),
      name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : `TSM Session · ${new Date(createdAt).toLocaleString()}`,
      kind: 'imported',
      windows,
      tags,
      createdAt,
    });

    if (rebuilt) {
      await saveSessionValidated(rebuilt, database);
      sessionsImported++;
    } else {
      sessionsSkipped++;
    }
  }

  return {
    detectedFormat: 'tsm-json',
    workspacesImported: 0,
    collectionsImported: 0,
    bookmarksImported: 0,
    sessionsImported,
    sessionsSkipped,
  };
}

export async function importNetscapeBookmarksHtml(
  htmlText: string,
  targetWorkspaceId: string,
  database: DockyardDB = db,
): Promise<ImportSummary> {
  const now = Date.now();
  const folderBuckets = new Map<string, BookmarkItem[]>();
  const folderStack: string[] = ['Imported Bookmarks'];

  // Lightweight regex line/token parser that works in both browser DOM & Node Vitest
  const tokenRegex = /<H3[^>]*>([\s\S]*?)<\/H3>|<A\s+([^>]*)>([\s\S]*?)<\/A>|<\/DL>/gi;
  let match: RegExpExecArray | null;
  let bookmarksImported = 0;

  while ((match = tokenRegex.exec(htmlText)) !== null) {
    if (match[1] !== undefined) {
      const folderName = decodeHtmlEntities(match[1].replace(/<[^>]+>/g, '').trim()) || 'Folder';
      folderStack.push(folderName);
    } else if (match[2] !== undefined && match[3] !== undefined) {
      const attrs = match[2];
      const hrefMatch = /HREF="([^"]+)"/i.exec(attrs);
      const url = hrefMatch ? decodeHtmlEntities(hrefMatch[1]) : '';
      if (!isRestorableUrl(url)) continue;

      const title = decodeHtmlEntities(match[3].replace(/<[^>]+>/g, '').trim()) || url;
      const bucketName = folderStack[folderStack.length - 1] || 'Imported Bookmarks';
      const list = folderBuckets.get(bucketName) ?? [];
      list.push({
        id: createId('bm'),
        title,
        url,
        tags: ['html-import'],
        createdAt: now,
      });
      folderBuckets.set(bucketName, list);
      bookmarksImported++;
    } else if (match[0].toUpperCase() === '</DL>') {
      if (folderStack.length > 1) folderStack.pop();
    }
  }

  const existingCols = await database.collections.where('workspaceId').equals(targetWorkspaceId).toArray();
  let order = existingCols.length;
  let collectionsImported = 0;

  for (const [folderName, items] of folderBuckets.entries()) {
    if (items.length === 0) continue;
    await database.collections.put({
      id: createId('col'),
      workspaceId: targetWorkspaceId,
      title: folderName,
      color: '#38BDF8',
      order: order++,
      displayLayout: 'list',
      iconSize: 'sm',
      tags: ['imported'],
      items,
      createdAt: now,
      updatedAt: now,
    });
    collectionsImported++;
  }

  return {
    detectedFormat: 'netscape-html',
    workspacesImported: 0,
    collectionsImported,
    bookmarksImported,
    sessionsImported: 0,
    sessionsSkipped: 0,
  };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

const BROWSER_IMPORT_COLORS = [
  '#38BDF8',
  '#2DD4BF',
  '#34D399',
  '#F59E0B',
  '#FB923C',
  '#7AA2F7',
  '#A78BFA',
  '#F43F5E',
];

const GENERIC_BOOKMARK_ROOTS = new Set([
  'bookmarks bar',
  'bookmarks toolbar',
  'bookmarks menu',
  'other bookmarks',
  'mobile bookmarks',
  'favorites bar',
  'other favorites',
  'speed dial',
]);

export interface BookmarkTreeNodeLike {
  id?: string;
  title?: string;
  url?: string;
  dateAdded?: number;
  children?: BookmarkTreeNodeLike[];
}

export interface BrowserBookmarkFolderBucket {
  folderTitle: string;
  items: BookmarkItem[];
}

export interface NativeBookmarksImportOptions {
  mode?: 'new-page' | 'current-page';
  pageName?: string;
  dedupe?: boolean;
}

/**
 * Walks a Chrome / Edge / Firefox bookmark tree and returns clean folder buckets
 * preserving nested folder hierarchies (e.g. "Work / Design") while keeping
 * top-level bar bookmarks in "Bookmarks Bar".
 */
export function collectBrowserBookmarkFolders(
  tree: BookmarkTreeNodeLike[],
  now = Date.now(),
): BrowserBookmarkFolderBucket[] {
  const buckets = new Map<string, BookmarkItem[]>();

  function walk(node: BookmarkTreeNodeLike, pathSegments: string[]) {
    if (node.url && isRestorableUrl(node.url)) {
      const folderTitle =
        pathSegments.length > 0 ? pathSegments.join(' / ') : 'Browser Bookmarks';
      const list = buckets.get(folderTitle) ?? [];
      list.push({
        id: createId('bm'),
        title: node.title?.trim() || node.url,
        url: node.url,
        tags: ['browser-bookmark'],
        createdAt: node.dateAdded || now,
      });
      buckets.set(folderTitle, list);
    }

    if (node.children && node.children.length > 0) {
      const rawTitle = node.title?.trim() || '';
      let nextPath = pathSegments;
      if (rawTitle) {
        if (
          pathSegments.length === 1 &&
          GENERIC_BOOKMARK_ROOTS.has(pathSegments[0].toLowerCase())
        ) {
          // Avoid noisy "Bookmarks Bar / Work / Design" prefixes for nested folders
          nextPath = [rawTitle];
        } else {
          nextPath = [...pathSegments, rawTitle];
        }
      }
      for (const child of node.children) {
        walk(child, nextPath);
      }
    }
  }

  for (const root of tree) {
    walk(root, []);
  }

  return Array.from(buckets.entries())
    .filter(([, items]) => items.length > 0)
    .map(([folderTitle, items]) => ({ folderTitle, items }));
}

export async function importBookmarkTreeIntoDatabase(
  tree: BookmarkTreeNodeLike[],
  targetWorkspaceId: string,
  options: NativeBookmarksImportOptions = {},
  database: DockyardDB = db,
): Promise<ImportSummary> {
  const mode = options.mode ?? 'new-page';
  const pageName = (options.pageName || 'Browser Bookmarks').trim() || 'Browser Bookmarks';
  const dedupe = options.dedupe !== false;
  const now = Date.now();

  const folders = collectBrowserBookmarkFolders(tree, now);

  let resolvedWorkspaceId = targetWorkspaceId;
  let workspacesImported = 0;

  if (mode === 'new-page') {
    const allWorkspaces = await database.workspaces.orderBy('order').toArray();
    const existingWs = allWorkspaces.find(
      (w) => !w.deletedAt && w.name.trim().toLowerCase() === pageName.toLowerCase(),
    );
    if (existingWs) {
      resolvedWorkspaceId = existingWs.id;
    } else {
      const newWs: Workspace = {
        id: createId('ws'),
        name: pageName,
        icon: 'Bookmark',
        order: allWorkspaces.length,
        columns: 3,
        createdAt: now,
        updatedAt: now,
      };
      await database.workspaces.put(newWs);
      resolvedWorkspaceId = newWs.id;
      workspacesImported = 1;
    }
  }

  const existingCols = (
    await database.collections.where('workspaceId').equals(resolvedWorkspaceId).toArray()
  ).filter((c) => !c.deletedAt);

  const existingColByTitle = new Map<string, BookmarkCollection>();
  for (const col of existingCols) {
    existingColByTitle.set(col.title.trim().toLowerCase(), col);
  }

  let order = existingCols.length;
  let collectionsImported = 0;
  let bookmarksImported = 0;
  let bookmarksSkipped = 0;

  for (let i = 0; i < folders.length; i++) {
    const { folderTitle, items } = folders[i];
    const titleKey = folderTitle.trim().toLowerCase();
    const existingCol = existingColByTitle.get(titleKey);

    if (existingCol && dedupe) {
      const existingUrls = new Set(existingCol.items.map((b) => b.url.trim().toLowerCase()));
      const newItems: BookmarkItem[] = [];
      for (const bm of items) {
        const urlKey = bm.url.trim().toLowerCase();
        if (existingUrls.has(urlKey)) {
          bookmarksSkipped++;
        } else {
          existingUrls.add(urlKey);
          newItems.push(bm);
        }
      }
      if (newItems.length > 0) {
        await database.collections.put({
          ...existingCol,
          items: [...existingCol.items, ...newItems],
          updatedAt: now,
        });
        bookmarksImported += newItems.length;
      }
    } else {
      const seen = new Set<string>();
      const uniqueItems: BookmarkItem[] = [];
      for (const bm of items) {
        const urlKey = bm.url.trim().toLowerCase();
        if (dedupe && seen.has(urlKey)) {
          bookmarksSkipped++;
          continue;
        }
        seen.add(urlKey);
        uniqueItems.push(bm);
      }
      if (uniqueItems.length === 0) continue;

      const createdCol: BookmarkCollection = {
        id: createId('col'),
        workspaceId: resolvedWorkspaceId,
        title: folderTitle,
        color: BROWSER_IMPORT_COLORS[(order + i) % BROWSER_IMPORT_COLORS.length],
        order: order++,
        displayLayout: 'list',
        iconSize: 'sm',
        tags: ['browser-import'],
        items: uniqueItems,
        createdAt: now,
        updatedAt: now,
      };
      await database.collections.put(createdCol);
      existingColByTitle.set(titleKey, createdCol);
      collectionsImported++;
      bookmarksImported += uniqueItems.length;
    }
  }

  return {
    detectedFormat: 'browser-bookmarks',
    workspacesImported,
    collectionsImported,
    bookmarksImported,
    bookmarksSkipped,
    targetWorkspaceId: resolvedWorkspaceId,
    sessionsImported: 0,
    sessionsSkipped: 0,
  };
}

export async function importNativeBrowserBookmarks(
  targetWorkspaceId: string,
  options: NativeBookmarksImportOptions = {},
  database: DockyardDB = db,
): Promise<ImportSummary> {
  const granted = await requestOptionalApiPermission('bookmarks', true);
  if (!granted) {
    throw new Error(
      'Optional "bookmarks" permission was denied. Approve the browser prompt to import native bookmarks.',
    );
  }

  const api = getBrowserApi();
  if (!api?.bookmarks?.getTree) {
    throw new Error('Browser Bookmarks API is not available in this context.');
  }

  const tree = await api.bookmarks.getTree();
  return importBookmarkTreeIntoDatabase(tree, targetWorkspaceId, options, database);
}

export function triggerFileDownload(filename: string, content: string, mimeType = 'application/json'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
