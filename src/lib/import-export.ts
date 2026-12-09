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

export async function importNativeBrowserBookmarks(
  targetWorkspaceId: string,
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
  const buckets = new Map<string, BookmarkItem[]>();
  const now = Date.now();
  let bookmarksImported = 0;

  function walk(node: chrome.bookmarks.BookmarkTreeNode, folderTitle: string) {
    if (node.url && isRestorableUrl(node.url)) {
      const list = buckets.get(folderTitle) ?? [];
      list.push({
        id: createId('bm'),
        title: node.title || node.url,
        url: node.url,
        tags: ['browser-bookmark'],
        createdAt: node.dateAdded || now,
      });
      buckets.set(folderTitle, list);
      bookmarksImported++;
    }
    if (node.children) {
      const nextFolder = node.title?.trim() || folderTitle;
      for (const child of node.children) {
        walk(child, nextFolder);
      }
    }
  }

  for (const root of tree) {
    walk(root, 'Browser Bookmarks');
  }

  const existingCols = await database.collections.where('workspaceId').equals(targetWorkspaceId).toArray();
  let order = existingCols.length;
  let collectionsImported = 0;

  for (const [folderName, items] of buckets.entries()) {
    if (items.length === 0) continue;
    await database.collections.put({
      id: createId('col'),
      workspaceId: targetWorkspaceId,
      title: folderName,
      color: '#2DD4BF',
      order: order++,
      displayLayout: 'list',
      iconSize: 'sm',
      tags: ['browser-import'],
      items,
      createdAt: now,
      updatedAt: now,
    });
    collectionsImported++;
  }

  return {
    detectedFormat: 'browser-bookmarks',
    workspacesImported: 0,
    collectionsImported,
    bookmarksImported,
    sessionsImported: 0,
    sessionsSkipped: 0,
  };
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
