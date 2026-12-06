import type {
  BookmarkCollection,
  DeviceSnapshot,
  LiveOpenWindow,
  SavedSession,
  Workspace,
} from '@/types/schema';

export type SearchResultKind = 'open-tab' | 'remote-tab' | 'bookmark' | 'session' | 'collection';

export interface UnifiedSearchResult {
  id: string;
  kind: SearchResultKind;
  title: string;
  subtitle: string;
  url?: string;
  badge?: string;
  tabId?: number;
  windowId?: number;
  sessionId?: string;
  workspaceId?: string;
  score: number;
}

function fuzzyScore(query: string, target: string): number {
  const q = query.toLowerCase().trim();
  const t = target.toLowerCase();
  if (!q) return 1;
  if (t === q) return 100;
  if (t.startsWith(q)) return 85;
  const idx = t.indexOf(q);
  if (idx >= 0) return 70 - Math.min(idx, 30);

  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length > 1 && tokens.every((tok) => t.includes(tok))) {
    return 55;
  }

  let qi = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) qi++;
  }
  if (qi === q.length) return 30;
  return 0;
}

export function searchEverything(params: {
  query: string;
  workspaces: Workspace[];
  collections: BookmarkCollection[];
  sessions: SavedSession[];
  openWindows: LiveOpenWindow[];
  remoteDevices?: DeviceSnapshot[];
  limit?: number;
}): UnifiedSearchResult[] {
  const results: UnifiedSearchResult[] = [];
  const wsMap = new Map(params.workspaces.map((w) => [w.id, w.name]));
  const q = params.query.trim();

  // 1. Live Open Tabs (This Device)
  for (const win of params.openWindows) {
    for (const tab of win.tabs) {
      const score = Math.max(fuzzyScore(q, tab.title), fuzzyScore(q, tab.url));
      if (score > 0) {
        results.push({
          id: `open_${tab.id}`,
          kind: 'open-tab',
          title: tab.title,
          subtitle: tab.url,
          url: tab.url,
          badge: tab.groupTitle || 'Open Tab',
          tabId: tab.id,
          windowId: tab.windowId,
          score: score + 5,
        });
      }
    }
  }

  // 2. Live Open Tabs on Other Devices
  for (const dev of params.remoteDevices ?? []) {
    for (const win of dev.windows) {
      for (const tab of win.tabs) {
        const score = Math.max(fuzzyScore(q, tab.title), fuzzyScore(q, tab.url), fuzzyScore(q, dev.deviceName));
        if (score > 0) {
          results.push({
            id: `rem_${dev.deviceId}_${tab.url}`,
            kind: 'remote-tab',
            title: tab.title,
            subtitle: `${dev.deviceName} · ${tab.url}`,
            url: tab.url,
            badge: dev.deviceName,
            score: score + 2,
          });
        }
      }
    }
  }

  // 3. Bookmarks
  for (const col of params.collections) {
    const wsName = wsMap.get(col.workspaceId) || 'Workspace';
    for (const bm of col.items) {
      if (bm.isDivider || bm.deletedAt) continue;
      const score = Math.max(
        fuzzyScore(q, bm.title),
        fuzzyScore(q, bm.url),
        fuzzyScore(q, `${col.title} ${bm.tags.join(' ')}`),
      );
      if (score > 0) {
        results.push({
          id: `bm_${bm.id}`,
          kind: 'bookmark',
          title: bm.title,
          subtitle: `${wsName} / ${col.title} · ${bm.url}`,
          url: bm.url,
          badge: col.title,
          workspaceId: col.workspaceId,
          score,
        });
      }
    }
  }

  // 4. Saved Sessions
  for (const sess of params.sessions) {
    const tabMatches = sess.windows.flatMap((w) => w.tabs).map((t) => `${t.title} ${t.url}`).join(' ');
    const score = Math.max(
      fuzzyScore(q, sess.name),
      fuzzyScore(q, sess.tags.join(' ')),
      q.length >= 2 ? Math.floor(fuzzyScore(q, tabMatches) * 0.8) : 0,
    );
    if (score > 0) {
      results.push({
        id: `ses_${sess.id}`,
        kind: 'session',
        title: sess.name,
        subtitle: `${sess.tabCount} tabs · ${sess.windowCount}w${sess.originDeviceName ? ` · ${sess.originDeviceName}` : ''}`,
        badge: sess.kind === 'manual' ? 'Session' : 'Auto-Save',
        sessionId: sess.id,
        score,
      });
    }
  }

  return results
    .sort((a, b) => b.score - a.score)
    .slice(0, params.limit ?? 30);
}
