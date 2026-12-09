import { createId, db, detectBrowserKind, type DockyardDB, getSettings, sha256Hex } from '@/lib/db';
import {
  captureBrowserWindows,
  closeBrowserTabs,
  isRestorableUrl,
  restoreSavedWindows,
} from '@/lib/browser-api';
import type {
  BookmarkCollection,
  SavedSession,
  SavedWindow,
  SessionKind,
} from '@/types/schema';

export function countTabsInWindows(windows: SavedWindow[]): number {
  return windows.reduce((sum, w) => sum + w.tabs.length, 0);
}

export async function computeSessionFingerprint(windows: SavedWindow[]): Promise<string> {
  const canonical = windows.map((w) =>
    w.tabs.map((t) => `${t.pinned ? '1' : '0'}:${t.groupId ?? ''}:${t.url}`).join('|'),
  );
  return sha256Hex(canonical.join('||'));
}

export async function computeSessionChecksum(
  session: Omit<SavedSession, 'checksum'>,
): Promise<string> {
  return sha256Hex(
    JSON.stringify({
      id: session.id,
      name: session.name,
      kind: session.kind,
      tabCount: session.tabCount,
      windowCount: session.windowCount,
      windows: session.windows,
      fingerprint: session.fingerprint,
      createdAt: session.createdAt,
    }),
  );
}

export function isValidSessionObject(candidate: unknown): candidate is SavedSession {
  if (!candidate || typeof candidate !== 'object') return false;
  const s = candidate as Partial<SavedSession>;
  if (typeof s.id !== 'string' || !s.id.trim()) return false;
  if (typeof s.name !== 'string') return false;
  if (!Array.isArray(s.windows) || s.windows.length === 0) return false;
  const hasTabs = s.windows.some((w) => Array.isArray(w?.tabs) && w.tabs.length > 0);
  return hasTabs;
}

export async function buildSavedSession(params: {
  name: string;
  kind: SessionKind;
  windows: SavedWindow[];
  tags?: string[];
  notes?: string;
  id?: string;
  createdAt?: number;
}): Promise<SavedSession | null> {
  const cleanedWindows: SavedWindow[] = params.windows
    .map((w) => ({
      ...w,
      tabGroups: Array.isArray(w.tabGroups) ? w.tabGroups : [],
      tabs: (w.tabs ?? [])
        .filter((t) => t && isRestorableUrl(t.url))
        .map((t, idx) => ({
          title: (t.title || t.url).trim(),
          url: t.url.trim(),
          favIconUrl: t.favIconUrl,
          pinned: Boolean(t.pinned),
          active: Boolean(t.active),
          groupId: t.groupId,
          index: idx,
        })),
    }))
    .filter((w) => w.tabs.length > 0);

  if (cleanedWindows.length === 0) return null;

  const now = Date.now();
  const createdAt = params.createdAt ?? now;
  const fingerprint = await computeSessionFingerprint(cleanedWindows);
  const core: Omit<SavedSession, 'checksum'> = {
    id: params.id ?? createId('ses'),
    name: params.name.trim() || formatDefaultSessionName(params.kind, createdAt),
    kind: params.kind,
    tags: params.tags ?? [],
    notes: params.notes,
    tabCount: countTabsInWindows(cleanedWindows),
    windowCount: cleanedWindows.length,
    windows: cleanedWindows,
    fingerprint,
    createdAt,
    updatedAt: now,
  };

  const checksum = await computeSessionChecksum(core);
  return { ...core, checksum };
}

export function formatDefaultSessionName(kind: SessionKind, timestamp = Date.now()): string {
  const d = new Date(timestamp);
  const dateStr = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const timeStr = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  if (kind === 'auto-interval') return `Auto-Save · ${dateStr}, ${timeStr}`;
  if (kind === 'auto-window-close') return `Closed Window · ${dateStr}, ${timeStr}`;
  return `Session · ${dateStr}, ${timeStr}`;
}

export async function saveSessionValidated(
  session: SavedSession,
  database: DockyardDB = db,
): Promise<SavedSession> {
  if (!isValidSessionObject(session)) {
    throw new Error('Refused to persist invalid or empty session snapshot');
  }
  await database.sessions.put(session);
  // Verify read-back integrity
  const verified = await database.sessions.get(session.id);
  if (!verified || verified.checksum !== session.checksum) {
    throw new Error('Session persistence integrity check failed');
  }
  return verified;
}

export async function captureAndSaveSession(
  options: {
    name?: string;
    scope: 'current' | 'all' | 'selected';
    selectedTabIds?: number[];
    closeAfterSave?: boolean;
    excludePinned?: boolean;
    tags?: string[];
    notes?: string;
    kind?: SessionKind;
  },
  database: DockyardDB = db,
): Promise<SavedSession | null> {
  const { windows, capturedTabIds } = await captureBrowserWindows({
    scope: options.scope,
    selectedTabIds: options.selectedTabIds,
  });

  if (windows.length === 0) return null;

  const settings = await getSettings(database);
  const kind = options.kind ?? 'manual';
  const session = await buildSavedSession({
    name: options.name || formatDefaultSessionName(kind),
    kind,
    windows,
    tags: options.tags ?? [],
    notes: options.notes,
  });

  if (!session) return null;
  session.originDeviceName = settings.deviceName;
  session.originBrowser = detectBrowserKind();
  await saveSessionValidated(session, database);

  if (options.closeAfterSave && capturedTabIds.length > 0) {
    await closeBrowserTabs(capturedTabIds, {
      excludePinned: options.excludePinned ?? true,
    });
  }

  return session;
}

export async function runAutoSaveSnapshot(
  kind: 'auto-interval' | 'auto-window-close' = 'auto-interval',
  database: DockyardDB = db,
): Promise<SavedSession | null> {
  const settings = await getSettings(database);
  if (!settings.autoSaveEnabled) return null;

  const { windows } = await captureBrowserWindows({ scope: 'all' });
  if (windows.length === 0) return null;

  const fingerprint = await computeSessionFingerprint(windows);

  // Deduplicate: skip if the newest active auto-save already matches current open tabs
  const autoSessions = (
    await database.sessions
      .where('kind')
      .anyOf('auto-interval', 'auto-window-close')
      .sortBy('createdAt')
  ).filter((s) => !s.deletedAt);

  if (autoSessions.length > 0 && autoSessions[autoSessions.length - 1].fingerprint === fingerprint) {
    return null;
  }

  const session = await buildSavedSession({
    name: formatDefaultSessionName(kind),
    kind,
    windows,
    tags: ['auto-backup'],
  });
  if (!session) return null;

  session.originDeviceName = settings.deviceName;
  session.originBrowser = detectBrowserKind();
  await saveSessionValidated(session, database);

  // Enforce retention policy for active auto-saved snapshots
  const updatedAuto = (
    await database.sessions
      .where('kind')
      .anyOf('auto-interval', 'auto-window-close')
      .sortBy('createdAt')
  ).filter((s) => !s.deletedAt);

  const maxKeep = Math.max(5, settings.autoSaveRetention || 40);
  if (updatedAuto.length > maxKeep) {
    const toDelete = updatedAuto.slice(0, updatedAuto.length - maxKeep).map((s) => s.id);
    await database.sessions.bulkDelete(toDelete);
  }

  return session;
}

export async function restoreSessionById(
  sessionId: string,
  options: { target: 'new-windows' | 'current-window'; lazy: boolean; selectedUrls?: string[] },
  database: DockyardDB = db,
): Promise<number> {
  const session = await database.sessions.get(sessionId);
  if (!session) return 0;

  if (options.selectedUrls && options.selectedUrls.length > 0) {
    const selectedSet = new Set(options.selectedUrls);
    const filteredWindows: SavedWindow[] = session.windows
      .map((w) => ({
        ...w,
        tabs: w.tabs.filter((t) => selectedSet.has(t.url)),
      }))
      .filter((w) => w.tabs.length > 0);
    return restoreSavedWindows(filteredWindows, {
      target: options.target,
      lazy: options.lazy,
    });
  }

  return restoreSavedWindows(session.windows, {
    target: options.target,
    lazy: options.lazy,
  });
}

export async function convertSessionToCollection(
  sessionId: string,
  workspaceId: string,
  database: DockyardDB = db,
): Promise<BookmarkCollection | null> {
  const session = await database.sessions.get(sessionId);
  if (!session) return null;

  const existingCols = await database.collections.where('workspaceId').equals(workspaceId).toArray();
  const now = Date.now();
  const seenUrls = new Set<string>();
  const items = [];

  for (const win of session.windows) {
    const groupLookup = new Map(win.tabGroups.map((g) => [g.id, g.title]));
    for (const tab of win.tabs) {
      if (seenUrls.has(tab.url)) continue;
      seenUrls.add(tab.url);
      items.push({
        id: createId('bm'),
        title: tab.title,
        url: tab.url,
        favicon: tab.favIconUrl,
        tags: [],
        groupName: tab.groupId !== undefined ? groupLookup.get(tab.groupId) : undefined,
        createdAt: now,
      });
    }
  }

  const collection: BookmarkCollection = {
    id: createId('col'),
    workspaceId,
    title: session.name,
    color: '#38BDF8',
    order: existingCols.length,
    displayLayout: 'list',
    iconSize: 'sm',
    tags: [...new Set(['from-session', ...session.tags])],
    items,
    createdAt: now,
    updatedAt: now,
  };

  await database.collections.put(collection);
  return collection;
}
