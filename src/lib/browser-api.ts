import type { LiveOpenTab, LiveOpenWindow, SavedTabGroup, SavedWindow } from '@/types/schema';

type BrowserLike = typeof chrome & {
  tabGroups?: typeof chrome.tabGroups;
  runtime?: typeof chrome.runtime;
};

export function getBrowserApi(): BrowserLike | null {
  const g = globalThis as unknown as { browser?: BrowserLike; chrome?: BrowserLike };
  return g.browser ?? g.chrome ?? null;
}

export function isFirefoxBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return navigator.userAgent.toLowerCase().includes('firefox');
}

export function isRestorableUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    // Only allow safe navigable web schemes; blocks javascript:, data:, about:, chrome://,
    // edge://, file://, chrome-extension://, moz-extension://, and view-source: URLs
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function getFaviconUrl(url: string, cachedFavicon?: string): string {
  if (
    cachedFavicon &&
    (cachedFavicon.startsWith('https://') ||
      cachedFavicon.startsWith('http://') ||
      cachedFavicon.startsWith('data:image/'))
  ) {
    return cachedFavicon;
  }
  try {
    const u = new URL(url);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return `https://icons.duckduckgo.com/ip3/${u.hostname}.ico`;
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function sanitizeWallpaperUrl(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/')) {
    return trimmed.replace(/["\\\r\n]/g, '');
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.toString().replace(/["\\\r\n]/g, '');
  } catch {
    return '';
  }
}

export async function getLiveOpenWindows(includeInternal = false): Promise<LiveOpenWindow[]> {
  const api = getBrowserApi();
  if (!api?.windows?.getAll) return [];

  const windows = await api.windows.getAll({ populate: true, windowTypes: ['normal'] });
  const groupMap = new Map<number, { title: string; color: string; collapsed: boolean }>();

  if (api.tabGroups?.query) {
    try {
      const groups = await api.tabGroups.query({});
      for (const grp of groups) {
        groupMap.set(grp.id, {
          title: grp.title || 'Group',
          color: grp.color || 'blue',
          collapsed: Boolean(grp.collapsed),
        });
      }
    } catch {
      // Gracefully skip if browser lacks tabGroups permission or support
    }
  }

  return windows
    .filter((w) => typeof w.id === 'number')
    .map((win) => {
      const tabs: LiveOpenTab[] = (win.tabs ?? [])
        .filter((t) => typeof t.id === 'number' && (includeInternal || isRestorableUrl(t.url)))
        .map((t) => {
          const gid = typeof t.groupId === 'number' && t.groupId >= 0 ? t.groupId : undefined;
          const grp = gid !== undefined ? groupMap.get(gid) : undefined;
          return {
            id: t.id!,
            windowId: win.id!,
            index: t.index,
            title: t.title || t.url || 'Untitled',
            url: t.url || '',
            favIconUrl: t.favIconUrl,
            pinned: Boolean(t.pinned),
            active: Boolean(t.active),
            discarded: Boolean(t.discarded),
            groupId: gid,
            groupTitle: grp?.title,
            groupColor: grp?.color,
          };
        });

      return {
        windowId: win.id!,
        focused: Boolean(win.focused),
        tabs,
      };
    })
    .filter((w) => w.tabs.length > 0);
}

export async function captureBrowserWindows(options: {
  scope: 'current' | 'all' | 'selected';
  selectedTabIds?: number[];
}): Promise<{ windows: SavedWindow[]; capturedTabIds: number[] }> {
  const api = getBrowserApi();
  if (!api?.windows?.getAll) {
    return { windows: [], capturedTabIds: [] };
  }

  const currentWindow =
    options.scope === 'current' ? await api.windows.getCurrent({ populate: true }) : null;
  const rawWindows =
    options.scope === 'current' && currentWindow
      ? [currentWindow]
      : await api.windows.getAll({ populate: true, windowTypes: ['normal'] });

  const groupMetaMap = new Map<number, SavedTabGroup>();
  if (api.tabGroups?.query) {
    try {
      const groups = await api.tabGroups.query({});
      for (const grp of groups) {
        groupMetaMap.set(grp.id, {
          id: grp.id,
          title: grp.title || '',
          color: grp.color || 'blue',
          collapsed: Boolean(grp.collapsed),
        });
      }
    } catch {
      // Ignore if tabGroups is unsupported on this browser version
    }
  }

  const selectedSet =
    options.scope === 'selected' && options.selectedTabIds
      ? new Set(options.selectedTabIds)
      : null;

  const savedWindows: SavedWindow[] = [];
  const capturedTabIds: number[] = [];

  for (const win of rawWindows) {
    const rawTabs = (win.tabs ?? []).filter((t) => {
      if (!isRestorableUrl(t.url)) return false;
      if (selectedSet && (typeof t.id !== 'number' || !selectedSet.has(t.id))) return false;
      return true;
    });

    if (rawTabs.length === 0) continue;

    const usedGroupIds = new Set<number>();
    const tabs = rawTabs.map((t, idx) => {
      if (typeof t.id === 'number') capturedTabIds.push(t.id);
      const gid = typeof t.groupId === 'number' && t.groupId >= 0 ? t.groupId : undefined;
      if (gid !== undefined) usedGroupIds.add(gid);

      return {
        title: t.title || t.url || 'Untitled',
        url: t.url!,
        favIconUrl: t.favIconUrl,
        pinned: Boolean(t.pinned),
        active: Boolean(t.active),
        groupId: gid,
        index: idx,
      };
    });

    const tabGroups: SavedTabGroup[] = [];
    for (const gid of usedGroupIds) {
      const meta = groupMetaMap.get(gid);
      if (meta) tabGroups.push(meta);
    }

    savedWindows.push({
      id: win.id,
      focused: win.focused,
      incognito: win.incognito,
      width: win.width,
      height: win.height,
      left: win.left,
      top: win.top,
      tabGroups,
      tabs,
    });
  }

  return { windows: savedWindows, capturedTabIds };
}

export async function createTabSmart(params: {
  url: string;
  windowId?: number;
  pinned?: boolean;
  active?: boolean;
  lazy?: boolean;
  title?: string;
}): Promise<number | undefined> {
  const api = getBrowserApi();
  if (!api?.tabs?.create) {
    if (typeof window !== 'undefined') window.open(params.url, '_blank', 'noopener');
    return undefined;
  }

  const isActive = Boolean(params.active);
  const shouldLazy = Boolean(params.lazy) && !isActive && !params.pinned;

  if (shouldLazy && isFirefoxBrowser()) {
    try {
      const created = await api.tabs.create({
        url: params.url,
        windowId: params.windowId,
        pinned: params.pinned,
        active: false,
        // Firefox natively supports creating tabs in discarded (lazy) state with title
        ...(params.title ? { title: params.title } : {}),
        discarded: true,
      } as chrome.tabs.CreateProperties);
      return created?.id;
    } catch {
      // Fall back to regular creation if Firefox rejects discarded for special URLs
    }
  }

  const created = await api.tabs.create({
    url: params.url,
    windowId: params.windowId,
    pinned: params.pinned,
    active: isActive,
  });

  if (shouldLazy && created?.id && api.tabs.discard) {
    // Discard tab on Chromium shortly after initialization to keep RAM low
    const tabId = created.id;
    setTimeout(() => {
      try {
        api.tabs.discard(tabId).catch?.(() => {});
      } catch {
        // Ignore if tab was activated or closed
      }
    }, 350);
  }

  return created?.id;
}

export async function restoreSavedWindows(
  windows: SavedWindow[],
  options: { target: 'new-windows' | 'current-window'; lazy: boolean },
): Promise<number> {
  const api = getBrowserApi();
  if (!api?.tabs?.create) return 0;

  let restoredCount = 0;

  for (let wIdx = 0; wIdx < windows.length; wIdx++) {
    const win = windows[wIdx];
    const validTabs = win.tabs.filter((t) => isRestorableUrl(t.url));
    if (validTabs.length === 0) continue;

    let targetWindowId: number | undefined;
    let firstCreatedTabId: number | undefined;

    if (options.target === 'new-windows' && api.windows?.create) {
      const first = validTabs[0];
      try {
        const createdWin = await api.windows.create({
          url: first.url,
          focused: wIdx === 0,
        });
        targetWindowId = createdWin?.id;
        firstCreatedTabId = createdWin?.tabs?.[0]?.id;
        if (firstCreatedTabId && first.pinned) {
          await api.tabs.update(firstCreatedTabId, { pinned: true }).catch(() => {});
        }
        restoredCount++;
      } catch {
        // Skip window if browser refuses to create it
        continue;
      }
    } else if (api.windows?.getCurrent) {
      const cur = await api.windows.getCurrent();
      targetWindowId = cur?.id;
    }

    const groupTabIds = new Map<number, number[]>();
    const startIdx = options.target === 'new-windows' ? 1 : 0;

    if (
      options.target === 'new-windows' &&
      firstCreatedTabId &&
      validTabs[0].groupId !== undefined &&
      !validTabs[0].pinned
    ) {
      groupTabIds.set(validTabs[0].groupId, [firstCreatedTabId]);
    }

    for (let i = startIdx; i < validTabs.length; i++) {
      const tab = validTabs[i];
      try {
        const tabId = await createTabSmart({
          url: tab.url,
          title: tab.title,
          windowId: targetWindowId,
          pinned: tab.pinned,
          active: false,
          lazy: options.lazy,
        });
        if (tabId !== undefined) {
          restoredCount++;
          if (tab.groupId !== undefined && !tab.pinned) {
            const list = groupTabIds.get(tab.groupId) ?? [];
            list.push(tabId);
            groupTabIds.set(tab.groupId, list);
          }
        }
      } catch {
        // Continue restoring remaining tabs if one URL fails
      }
    }

    // Reconstruct native Tab Groups on Chrome 89+ and Firefox 139+
    if (api.tabs.group && api.tabGroups?.update && groupTabIds.size > 0) {
      for (const [oldGroupId, tabIds] of groupTabIds.entries()) {
        if (tabIds.length === 0) continue;
        try {
          const newGroupId = await api.tabs.group({
            tabIds: tabIds as [number, ...number[]],
            createProperties: targetWindowId ? { windowId: targetWindowId } : undefined,
          });
          const meta = win.tabGroups.find((g) => g.id === oldGroupId);
          if (meta && typeof newGroupId === 'number') {
            await api.tabGroups.update(newGroupId, {
              title: meta.title,
              color: meta.color as chrome.tabGroups.ColorEnum,
              collapsed: meta.collapsed,
            });
          }
        } catch {
          // Graceful fallback if grouping fails on browser version
        }
      }
    }
  }

  return restoredCount;
}

export async function openUrlsBatch(
  urls: Array<{ url: string; title?: string }>,
  options: { newWindow?: boolean; lazy?: boolean } = {},
): Promise<number> {
  const valid = urls.filter((u) => isRestorableUrl(u.url));
  if (valid.length === 0) return 0;

  return restoreSavedWindows(
    [
      {
        tabGroups: [],
        tabs: valid.map((u, idx) => ({
          url: u.url,
          title: u.title || u.url,
          pinned: false,
          index: idx,
        })),
      },
    ],
    {
      target: options.newWindow ? 'new-windows' : 'current-window',
      lazy: Boolean(options.lazy),
    },
  );
}

export async function focusBrowserTab(tabId: number, windowId?: number): Promise<void> {
  const api = getBrowserApi();
  if (!api?.tabs?.update) return;
  await api.tabs.update(tabId, { active: true });
  if (windowId !== undefined && api.windows?.update) {
    await api.windows.update(windowId, { focused: true });
  }
}

export async function closeBrowserTabs(
  tabIds: number[],
  options: { excludePinned?: boolean } = {},
): Promise<void> {
  const api = getBrowserApi();
  if (!api?.tabs?.remove || tabIds.length === 0) return;

  let toClose = tabIds;
  if (options.excludePinned && api.tabs.get) {
    const filtered: number[] = [];
    for (const id of tabIds) {
      try {
        const t = await api.tabs.get(id);
        if (!t.pinned) filtered.push(id);
      } catch {
        // Tab already closed
      }
    }
    toClose = filtered;
  }

  if (toClose.length > 0) {
    await api.tabs.remove(toClose);
  }
}

export async function requestOriginHostPermission(
  urlStr: string,
  interactive = true,
): Promise<boolean> {
  return requestOriginsHostPermissions([urlStr], interactive);
}

export async function requestOriginsHostPermissions(
  urls: string[],
  interactive = true,
): Promise<boolean> {
  const api = getBrowserApi();
  if (!api?.permissions?.contains) return true;
  try {
    const origins = Array.from(
      new Set(
        urls.map((raw) => {
          const u = new URL(raw);
          return `${u.protocol}//${u.host}/*`;
        }),
      ),
    );
    if (origins.length === 0) return false;
    const already = await api.permissions.contains({ origins });
    if (already) return true;
    if (!interactive || !api.permissions.request) return false;
    return await api.permissions.request({ origins });
  } catch {
    return false;
  }
}

export async function requestOptionalApiPermission(
  permission: 'identity' | 'bookmarks',
  interactive = true,
): Promise<boolean> {
  const api = getBrowserApi();
  if (!api?.permissions?.contains) return true;
  try {
    const already = await api.permissions.contains({ permissions: [permission] });
    if (already) return true;
    if (!interactive || !api.permissions.request) return false;
    const granted = await api.permissions.request({ permissions: [permission] });
    return Boolean(granted);
  } catch {
    return false;
  }
}

export async function openDockyardDashboardTab(): Promise<void> {
  const api = getBrowserApi();
  if (!api?.runtime?.getURL || !api?.tabs?.create) return;
  const url = api.runtime.getURL('dashboard.html');
  const existing = await api.tabs.query({ url });
  if (existing.length > 0 && existing[0].id !== undefined) {
    await focusBrowserTab(existing[0].id, existing[0].windowId);
    return;
  }
  await api.tabs.create({ url });
}
