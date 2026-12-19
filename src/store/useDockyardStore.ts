import { useCallback, useEffect, useState } from 'react';
import {
  createDefaultSettings,
  createId,
  db,
  ensureSeedData,
  getSettings,
  updateSettings,
} from '@/lib/db';
import { applyAppearanceToDocument } from '@/lib/themes';
import { getBrowserApi, getLiveOpenWindows, normalizeUrl } from '@/lib/browser-api';
import { moveBookmarkInDb, reorderCollectionsInDb } from '@/lib/dnd';
import type {
  BookmarkCollection,
  BookmarkDisplayLayout,
  BookmarkItem,
  DeviceSnapshot,
  DockyardSettings,
  LiveOpenWindow,
  SavedSession,
  UtilityWidget,
  WidgetType,
  Workspace,
} from '@/types/schema';

export interface ToastAction {
  label: string;
  onAction: () => Promise<void> | void;
}

export function useDockyardStore() {
  const [loading, setLoading] = useState(true);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('ws_home');
  const [collections, setCollections] = useState<BookmarkCollection[]>([]);
  const [widgets, setWidgets] = useState<UtilityWidget[]>([]);
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [remoteDevices, setRemoteDevices] = useState<DeviceSnapshot[]>([]);
  const [settings, setSettings] = useState<DockyardSettings>(createDefaultSettings);
  const [openWindows, setOpenWindows] = useState<LiveOpenWindow[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [toastAction, setToastAction] = useState<ToastAction | null>(null);

  const notify = useCallback((msg: string, action?: ToastAction) => {
    setToast(msg);
    setToastAction(action ?? null);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => {
      setToast(null);
      setToastAction(null);
    }, toastAction ? 6500 : 4500);
    return () => clearTimeout(t);
  }, [toast, toastAction]);

  const refreshOpenTabs = useCallback(async () => {
    try {
      const wins = await getLiveOpenWindows(false);
      setOpenWindows(wins);
    } catch {
      setOpenWindows([]);
    }
  }, []);

  const reloadAll = useCallback(async () => {
    await ensureSeedData();
    const [wsRaw, colsRaw, wgsRaw, sessRaw, devsRaw, st] = await Promise.all([
      db.workspaces.orderBy('order').toArray(),
      db.collections.orderBy('order').toArray(),
      db.widgets.orderBy('order').toArray(),
      db.sessions.orderBy('createdAt').reverse().toArray(),
      db.devices.orderBy('updatedAt').reverse().toArray(),
      getSettings(),
    ]);

    const ws = wsRaw.filter((w) => !w.deletedAt);
    const cols = colsRaw
      .filter((c) => !c.deletedAt)
      .map((c) => ({ ...c, items: (c.items ?? []).filter((i) => !i.deletedAt) }));
    const wgs = wgsRaw.filter((w) => !w.deletedAt);
    const sess = sessRaw.filter((s) => !s.deletedAt);
    const otherDevs = devsRaw.filter((d) => d.deviceId !== st.deviceId);

    setWorkspaces(ws);
    setCollections(cols);
    setWidgets(wgs);
    setSessions(sess);
    setRemoteDevices(otherDevs);
    setSettings(st);
    applyAppearanceToDocument(st.themeId, st.styleId, st.colorScheme);

    setActiveWorkspaceId((prev) => (ws.some((w) => w.id === prev) ? prev : ws[0]?.id || 'ws_home'));
    setLoading(false);
  }, []);

  useEffect(() => {
    reloadAll();
    refreshOpenTabs();

    const api = getBrowserApi();
    if (!api?.tabs) return;

    let tabRefreshTimer: ReturnType<typeof setTimeout> | null = null;
    const onTabChange = () => {
      if (tabRefreshTimer) clearTimeout(tabRefreshTimer);
      tabRefreshTimer = setTimeout(() => {
        refreshOpenTabs();
      }, 250);
    };
    api.tabs.onCreated?.addListener(onTabChange);
    api.tabs.onRemoved?.addListener(onTabChange);
    api.tabs.onUpdated?.addListener(onTabChange);
    api.tabs.onMoved?.addListener(onTabChange);
    api.windows?.onCreated?.addListener(onTabChange);
    api.windows?.onRemoved?.addListener(onTabChange);

    const onMessage = (msg: { type?: string }) => {
      if (msg?.type === 'DOCKYARD_DATA_UPDATED') {
        reloadAll();
      }
    };
    api.runtime?.onMessage?.addListener(onMessage);

    return () => {
      if (tabRefreshTimer) clearTimeout(tabRefreshTimer);
      api.tabs.onCreated?.removeListener(onTabChange);
      api.tabs.onRemoved?.removeListener(onTabChange);
      api.tabs.onUpdated?.removeListener(onTabChange);
      api.tabs.onMoved?.removeListener(onTabChange);
      api.windows?.onCreated?.removeListener(onTabChange);
      api.windows?.onRemoved?.removeListener(onTabChange);
      api.runtime?.onMessage?.removeListener(onMessage);
    };
  }, [reloadAll, refreshOpenTabs]);

  const broadcastUpdate = useCallback(() => {
    const api = getBrowserApi();
    api?.runtime?.sendMessage?.({ type: 'DOCKYARD_DATA_UPDATED' }).catch?.(() => {});
  }, []);

  const patchSettings = useCallback(
    async (patch: Partial<DockyardSettings>) => {
      const next = await updateSettings(patch);
      setSettings(next);
      applyAppearanceToDocument(next.themeId, next.styleId, next.colorScheme);
      broadcastUpdate();
      if (
        patch.autoSaveEnabled !== undefined ||
        patch.autoSaveIntervalMinutes !== undefined ||
        patch.sync !== undefined
      ) {
        getBrowserApi()?.runtime?.sendMessage?.({ type: 'DOCKYARD_RESCHEDULE_ALARM' }).catch?.(() => {});
      }
      return next;
    },
    [broadcastUpdate],
  );

  // Workspaces CRUD (tombstone-safe delete)
  const addWorkspace = useCallback(
    async (name: string): Promise<Workspace | undefined> => {
      const trimmed = name.trim();
      if (!trimmed) return undefined;
      const now = Date.now();
      const ws: Workspace = {
        id: createId('ws'),
        name: trimmed,
        icon: 'Layers',
        order: workspaces.length,
        columns: 3,
        createdAt: now,
        updatedAt: now,
      };
      await db.workspaces.put(ws);
      await reloadAll();
      setActiveWorkspaceId(ws.id);
      broadcastUpdate();
      notify(`Created page "${trimmed}"`);
      return ws;
    },
    [workspaces.length, reloadAll, broadcastUpdate, notify],
  );

  const deleteWorkspace = useCallback(
    async (wsId: string) => {
      if (workspaces.length <= 1) {
        notify('You must keep at least one workspace.');
        return;
      }
      const now = Date.now();
      let deletedName = 'Workspace';
      const deletedColIds: string[] = [];
      const deletedWidgetIds: string[] = [];
      await db.transaction('rw', [db.workspaces, db.collections, db.widgets], async () => {
        const ws = await db.workspaces.get(wsId);
        if (ws) {
          deletedName = ws.name;
          await db.workspaces.put({ ...ws, deletedAt: now, updatedAt: now });
        }
        const wsCols = await db.collections.where('workspaceId').equals(wsId).toArray();
        for (const c of wsCols) {
          if (!c.deletedAt) {
            deletedColIds.push(c.id);
            await db.collections.put({ ...c, deletedAt: now, updatedAt: now });
          }
        }
        const wsWidgets = await db.widgets.where('workspaceId').equals(wsId).toArray();
        for (const w of wsWidgets) {
          if (!w.deletedAt) {
            deletedWidgetIds.push(w.id);
            await db.widgets.put({ ...w, deletedAt: now, updatedAt: now });
          }
        }
      });
      await reloadAll();
      broadcastUpdate();
      notify(`Deleted workspace "${deletedName}"`, {
        label: 'Undo',
        onAction: async () => {
          const restoreTs = Date.now();
          await db.transaction('rw', [db.workspaces, db.collections, db.widgets], async () => {
            const ws = await db.workspaces.get(wsId);
            if (ws) await db.workspaces.put({ ...ws, deletedAt: undefined, updatedAt: restoreTs });
            for (const cid of deletedColIds) {
              const c = await db.collections.get(cid);
              if (c) await db.collections.put({ ...c, deletedAt: undefined, updatedAt: restoreTs });
            }
            for (const wid of deletedWidgetIds) {
              const w = await db.widgets.get(wid);
              if (w) await db.widgets.put({ ...w, deletedAt: undefined, updatedAt: restoreTs });
            }
          });
          await reloadAll();
          setActiveWorkspaceId(wsId);
          broadcastUpdate();
          notify(`Restored workspace "${deletedName}"`);
        },
      });
    },
    [workspaces.length, reloadAll, broadcastUpdate, notify],
  );

  const renameWorkspace = useCallback(
    async (wsId: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const ws = await db.workspaces.get(wsId);
      if (!ws || ws.name === trimmed) return;
      await db.workspaces.put({ ...ws, name: trimmed, updatedAt: Date.now() });
      await reloadAll();
      broadcastUpdate();
      notify(`Renamed workspace to "${trimmed}"`);
    },
    [reloadAll, broadcastUpdate, notify],
  );

  const updateWorkspaceColumns = useCallback(
    async (wsId: string, columns: 2 | 3 | 4) => {
      const ws = await db.workspaces.get(wsId);
      if (!ws) return;
      await db.workspaces.put({ ...ws, columns, updatedAt: Date.now() });
      await reloadAll();
      broadcastUpdate();
    },
    [reloadAll, broadcastUpdate],
  );

  // Collections CRUD (tombstone-safe delete)
  const addCollection = useCallback(
    async (params: { title: string; color?: string; workspaceId?: string; displayLayout?: BookmarkDisplayLayout }) => {
      const wsId = params.workspaceId || activeWorkspaceId;
      const count = collections.filter((c) => c.workspaceId === wsId).length;
      const now = Date.now();
      const col: BookmarkCollection = {
        id: createId('col'),
        workspaceId: wsId,
        title: params.title.trim() || 'New Collection',
        color: params.color || '#38BDF8',
        order: count,
        displayLayout: params.displayLayout || settings.defaultBookmarkLayout || 'list',
        iconSize: 'sm',
        tags: [],
        items: [],
        createdAt: now,
        updatedAt: now,
      };
      await db.collections.put(col);
      await reloadAll();
      broadcastUpdate();
      notify(`Added collection "${col.title}"`);
      return col;
    },
    [activeWorkspaceId, collections, settings.defaultBookmarkLayout, reloadAll, broadcastUpdate, notify],
  );

  const updateCollection = useCallback(
    async (colId: string, patch: Partial<BookmarkCollection>) => {
      const existing = await db.collections.get(colId);
      if (!existing) return;
      await db.collections.put({ ...existing, ...patch, updatedAt: Date.now() });
      await reloadAll();
      broadcastUpdate();
    },
    [reloadAll, broadcastUpdate],
  );

  const deleteCollection = useCallback(
    async (colId: string) => {
      const existing = await db.collections.get(colId);
      if (!existing) return;
      const now = Date.now();
      await db.collections.put({ ...existing, deletedAt: now, updatedAt: now });
      await reloadAll();
      broadcastUpdate();
      notify(`Deleted "${existing.title}"`, {
        label: 'Undo',
        onAction: async () => {
          const cur = await db.collections.get(colId);
          if (cur) {
            await db.collections.put({ ...cur, deletedAt: undefined, updatedAt: Date.now() });
            await reloadAll();
            broadcastUpdate();
            notify(`Restored "${existing.title}"`);
          }
        },
      });
    },
    [reloadAll, broadcastUpdate, notify],
  );

  const reorderCollections = useCallback(
    async (workspaceId: string, sourceColId: string, targetColId: string) => {
      const changed = await reorderCollectionsInDb(workspaceId, sourceColId, targetColId);
      if (!changed) return;
      await reloadAll();
      broadcastUpdate();
    },
    [reloadAll, broadcastUpdate],
  );

  const moveCollectionToWorkspace = useCallback(
    async (colId: string, targetWorkspaceId: string) => {
      const existing = await db.collections.get(colId);
      if (!existing || existing.workspaceId === targetWorkspaceId) return;
      const targetCount = (
        await db.collections.where('workspaceId').equals(targetWorkspaceId).toArray()
      ).filter((c) => !c.deletedAt).length;
      const targetWs = await db.workspaces.get(targetWorkspaceId);
      await db.collections.put({
        ...existing,
        workspaceId: targetWorkspaceId,
        order: targetCount,
        updatedAt: Date.now(),
      });
      await reloadAll();
      broadcastUpdate();
      notify(`Moved "${existing.title}" to ${targetWs?.name || 'page'}`);
    },
    [reloadAll, broadcastUpdate, notify],
  );

  const duplicateCollection = useCallback(
    async (colId: string) => {
      const existing = await db.collections.get(colId);
      if (!existing) return;
      const now = Date.now();
      const wsCols = (
        await db.collections.where('workspaceId').equals(existing.workspaceId).toArray()
      ).filter((c) => !c.deletedAt);
      const clone: BookmarkCollection = {
        ...existing,
        id: createId('col'),
        title: `${existing.title} (Copy)`,
        order: wsCols.length,
        items: existing.items
          .filter((i) => !i.deletedAt)
          .map((i) => ({ ...i, id: createId('bm'), createdAt: now, updatedAt: now })),
        createdAt: now,
        updatedAt: now,
        deletedAt: undefined,
      };
      await db.collections.put(clone);
      await reloadAll();
      broadcastUpdate();
      notify(`Duplicated "${existing.title}"`);
    },
    [reloadAll, broadcastUpdate, notify],
  );

  // Bookmarks CRUD (tombstone-safe remove + inline editing + DnD move)
  const addBookmarkToCollection = useCallback(
    async (
      colId: string,
      input: { title: string; url: string; favicon?: string; note?: string; tags?: string[] },
    ) => {
      const col = await db.collections.get(colId);
      if (!col) return;
      const url = normalizeUrl(input.url);
      if (!url) return;

      const now = Date.now();
      const bm: BookmarkItem = {
        id: createId('bm'),
        title: input.title.trim() || url,
        url,
        favicon: input.favicon,
        note: input.note?.trim() || undefined,
        tags: input.tags ?? [],
        createdAt: now,
        updatedAt: now,
      };
      await db.collections.put({
        ...col,
        items: [...col.items, bm],
        updatedAt: now,
      });
      await reloadAll();
      broadcastUpdate();
    },
    [reloadAll, broadcastUpdate],
  );

  const addBookmarksBatchToCollection = useCallback(
    async (
      colId: string,
      inputs: Array<{ title: string; url: string; favicon?: string; note?: string; tags?: string[] }>,
      options: { dedupe?: boolean } = { dedupe: true },
    ): Promise<number> => {
      const col = await db.collections.get(colId);
      if (!col || inputs.length === 0) return 0;

      const existingKeys = new Set(
        col.items
          .filter((i) => !i.deletedAt)
          .map((i) => i.url.replace(/\/+$/, '').toLowerCase()),
      );
      const now = Date.now();
      const added: BookmarkItem[] = [];

      for (const input of inputs) {
        const url = normalizeUrl(input.url);
        if (!url) continue;
        const key = url.replace(/\/+$/, '').toLowerCase();
        if (options.dedupe && existingKeys.has(key)) continue;
        existingKeys.add(key);
        added.push({
          id: createId('bm'),
          title: input.title.trim() || url,
          url,
          favicon: input.favicon,
          note: input.note?.trim() || undefined,
          tags: input.tags ?? [],
          createdAt: now,
          updatedAt: now,
        });
      }

      if (added.length === 0) return 0;

      await db.collections.put({
        ...col,
        items: [...col.items, ...added],
        updatedAt: now,
      });
      await reloadAll();
      broadcastUpdate();
      return added.length;
    },
    [reloadAll, broadcastUpdate],
  );

  const updateBookmark = useCallback(
    async (
      colId: string,
      bookmarkId: string,
      patch: { title?: string; url?: string; note?: string; tags?: string[] },
    ) => {
      const col = await db.collections.get(colId);
      if (!col) return;
      const now = Date.now();
      const normalizedUrl = patch.url !== undefined ? normalizeUrl(patch.url) : undefined;
      await db.collections.put({
        ...col,
        items: col.items.map((item) => {
          if (item.id !== bookmarkId) return item;
          return {
            ...item,
            ...(patch.title !== undefined ? { title: patch.title.trim() || item.title } : {}),
            ...(normalizedUrl ? { url: normalizedUrl } : {}),
            ...(patch.note !== undefined ? { note: patch.note.trim() || undefined } : {}),
            ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
            updatedAt: now,
          };
        }),
        updatedAt: now,
      });
      await reloadAll();
      broadcastUpdate();
      notify('Bookmark updated');
    },
    [reloadAll, broadcastUpdate, notify],
  );

  const removeBookmark = useCallback(
    async (colId: string, bookmarkId: string) => {
      const col = await db.collections.get(colId);
      if (!col) return;
      const target = col.items.find((i) => i.id === bookmarkId);
      const now = Date.now();
      await db.collections.put({
        ...col,
        items: col.items.map((i) =>
          i.id === bookmarkId ? { ...i, deletedAt: now, updatedAt: now } : i,
        ),
        updatedAt: now,
      });
      await reloadAll();
      broadcastUpdate();
      if (target) {
        notify(`Removed "${target.title}"`, {
          label: 'Undo',
          onAction: async () => {
            const freshCol = await db.collections.get(colId);
            if (!freshCol) return;
            const restoreTs = Date.now();
            await db.collections.put({
              ...freshCol,
              items: freshCol.items.map((i) =>
                i.id === bookmarkId ? { ...i, deletedAt: undefined, updatedAt: restoreTs } : i,
              ),
              updatedAt: restoreTs,
            });
            await reloadAll();
            broadcastUpdate();
            notify(`Restored "${target.title}"`);
          },
        });
      }
    },
    [reloadAll, broadcastUpdate, notify],
  );

  const moveBookmark = useCallback(
    async (
      sourceColId: string,
      bookmarkId: string,
      targetColId: string,
      targetBookmarkId?: string,
    ) => {
      const moved = await moveBookmarkInDb(sourceColId, bookmarkId, targetColId, targetBookmarkId);
      if (!moved) return;
      await reloadAll();
      broadcastUpdate();
      if (sourceColId !== targetColId) {
        notify('Moved bookmark to collection');
      }
    },
    [reloadAll, broadcastUpdate, notify],
  );

  const sortCollectionItems = useCallback(
    async (colId: string, by: 'title-asc' | 'newest' | 'dedupe') => {
      const col = await db.collections.get(colId);
      if (!col) return;
      const now = Date.now();
      let nextItems = [...col.items];
      if (by === 'title-asc') {
        nextItems.sort((a, b) => a.title.localeCompare(b.title));
      } else if (by === 'newest') {
        nextItems.sort((a, b) => b.createdAt - a.createdAt);
      } else if (by === 'dedupe') {
        const seen = new Set<string>();
        let removed = 0;
        nextItems = nextItems.map((item) => {
          if (item.deletedAt) return item;
          const key = item.url.replace(/\/+$/, '').toLowerCase();
          if (seen.has(key)) {
            removed++;
            return { ...item, deletedAt: now, updatedAt: now };
          }
          seen.add(key);
          return item;
        });
        notify(`Removed ${removed} duplicate bookmark(s)`);
      }
      await db.collections.put({ ...col, items: nextItems, updatedAt: now });
      await reloadAll();
      broadcastUpdate();
    },
    [reloadAll, broadcastUpdate, notify],
  );

  // Utility Widgets CRUD
  const addWidget = useCallback(
    async (type: WidgetType) => {
      const now = Date.now();
      const titles: Record<WidgetType, string> = {
        notes: 'Notes',
        tasks: 'Tasks',
        pomodoro: 'Focus Timer',
      };
      const wg: UtilityWidget = {
        id: createId('wg'),
        workspaceId: activeWorkspaceId,
        type,
        title: titles[type],
        order: widgets.filter((w) => w.workspaceId === activeWorkspaceId).length,
        enabled: true,
        content: type === 'notes' ? '' : undefined,
        tasks: type === 'tasks' ? [] : undefined,
        pomodoroMinutes: type === 'pomodoro' ? 25 : undefined,
        updatedAt: now,
      };
      await db.widgets.put(wg);
      await reloadAll();
      broadcastUpdate();
      notify(`Added ${titles[type]} widget`);
    },
    [activeWorkspaceId, widgets, reloadAll, broadcastUpdate, notify],
  );

  const updateWidget = useCallback(
    async (widgetId: string, patch: Partial<UtilityWidget>) => {
      const existing = await db.widgets.get(widgetId);
      if (!existing) return;
      await db.widgets.put({ ...existing, ...patch, updatedAt: Date.now() });
      await reloadAll();
      broadcastUpdate();
    },
    [reloadAll, broadcastUpdate],
  );

  const deleteWidget = useCallback(
    async (widgetId: string) => {
      const existing = await db.widgets.get(widgetId);
      if (existing) {
        const now = Date.now();
        await db.widgets.put({ ...existing, deletedAt: now, updatedAt: now });
      }
      await reloadAll();
      broadcastUpdate();
    },
    [reloadAll, broadcastUpdate],
  );

  // Sessions CRUD (tombstone-safe delete + Undo)
  const deleteSession = useCallback(
    async (sessionId: string) => {
      const existing = await db.sessions.get(sessionId);
      if (!existing) return;
      const now = Date.now();
      await db.sessions.put({ ...existing, deletedAt: now, updatedAt: now });
      await reloadAll();
      broadcastUpdate();
      notify(`Deleted session "${existing.name}"`, {
        label: 'Undo',
        onAction: async () => {
          const cur = await db.sessions.get(sessionId);
          if (cur) {
            await db.sessions.put({ ...cur, deletedAt: undefined, updatedAt: Date.now() });
            await reloadAll();
            broadcastUpdate();
            notify(`Restored session "${existing.name}"`);
          }
        },
      });
    },
    [reloadAll, broadcastUpdate, notify],
  );

  const renameSession = useCallback(
    async (sessionId: string, name: string) => {
      const s = await db.sessions.get(sessionId);
      if (!s || !name.trim()) return;
      await db.sessions.put({ ...s, name: name.trim(), updatedAt: Date.now() });
      await reloadAll();
      broadcastUpdate();
    },
    [reloadAll, broadcastUpdate],
  );

  const totalOpenTabs = openWindows.reduce((acc, w) => acc + w.tabs.length, 0);

  return {
    loading,
    workspaces,
    activeWorkspaceId,
    setActiveWorkspaceId,
    collections,
    widgets,
    sessions,
    remoteDevices,
    settings,
    openWindows,
    totalOpenTabs,
    toast,
    toastAction,
    notify,
    clearToast: () => {
      setToast(null);
      setToastAction(null);
    },
    reloadAll,
    refreshOpenTabs,
    patchSettings,
    addWorkspace,
    renameWorkspace,
    deleteWorkspace,
    updateWorkspaceColumns,
    addCollection,
    updateCollection,
    deleteCollection,
    reorderCollections,
    moveCollectionToWorkspace,
    duplicateCollection,
    addBookmarkToCollection,
    addBookmarksBatchToCollection,
    updateBookmark,
    removeBookmark,
    moveBookmark,
    sortCollectionItems,
    addWidget,
    updateWidget,
    deleteWidget,
    deleteSession,
    renameSession,
  };
}
