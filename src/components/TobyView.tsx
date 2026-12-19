import React, { useMemo, useState } from 'react';
import {
  Anchor,
  Archive,
  CopyX,
  ExternalLink,
  FolderPlus,
  GripVertical,
  Laptop,
  Pin,
  Plus,
  X,
} from 'lucide-react';
import {
  closeBrowserTabs,
  createTabSmart,
  focusBrowserTab,
  getHostname,
} from '@/lib/browser-api';
import { buildSavedSession, saveSessionValidated } from '@/lib/sessions';
import { STYLES } from '@/lib/themes';
import { BookmarkCollectionCard } from '@/components/BookmarkCollectionCard';
import { DockyardCheckbox } from '@/components/ui/DockyardCheckbox';
import { FaviconImg } from '@/components/ui/FaviconImg';
import type {
  BookmarkCollection,
  DeviceSnapshot,
  DockyardSettings,
  LiveOpenWindow,
  SavedSession,
  Workspace,
} from '@/types/schema';

interface TobyViewProps {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  onSelectWorkspace: (id: string) => void;
  collections: BookmarkCollection[];
  allCollections: BookmarkCollection[];
  sessions: SavedSession[];
  openWindows: LiveOpenWindow[];
  remoteDevices: DeviceSnapshot[];
  settings: DockyardSettings;
  onAddCollection: (params: { title: string; color?: string }) => void;
  onUpdateCollection: (colId: string, patch: Partial<BookmarkCollection>) => void;
  onDeleteCollection: (colId: string) => void;
  onDuplicateCollection: (colId: string) => void;
  onMoveCollectionToWorkspace: (colId: string, targetWorkspaceId: string) => void;
  onOpenImportTabs: (colId?: string) => void;
  onAddBookmark: (
    colId: string,
    input: { title: string; url: string; favicon?: string; note?: string; tags?: string[] },
  ) => Promise<void> | void;
  onUpdateBookmark: (
    colId: string,
    bookmarkId: string,
    patch: { title?: string; url?: string; note?: string; tags?: string[] },
  ) => Promise<void> | void;
  onRemoveBookmark: (colId: string, bookmarkId: string) => void;
  onMoveBookmark: (
    sourceColId: string,
    bookmarkId: string,
    targetColId: string,
    targetBookmarkId?: string,
  ) => Promise<void> | void;
  onReorderCollection: (workspaceId: string, sourceColId: string, targetColId: string) => void;
  onSortItems: (colId: string, by: 'title-asc' | 'newest' | 'dedupe') => void;
  onOpenSaveSession: (selectedTabIds?: number[]) => void;
  onOpenSessionsDrawer: () => void;
  onRestoreSession: (sessionId: string) => void;
  onRefreshTabs: () => void;
  onReload: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const SIDEBAR_TAB_SLICE = 60;

export const TobyView: React.FC<TobyViewProps> = ({
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  collections,
  allCollections,
  sessions,
  openWindows,
  remoteDevices,
  settings,
  onAddCollection,
  onUpdateCollection,
  onDeleteCollection,
  onDuplicateCollection,
  onMoveCollectionToWorkspace,
  onOpenImportTabs,
  onAddBookmark,
  onUpdateBookmark,
  onRemoveBookmark,
  onMoveBookmark,
  onReorderCollection,
  onSortItems,
  onOpenSaveSession,
  onOpenSessionsDrawer,
  onRestoreSession,
  onRefreshTabs,
  onReload,
  onNotify,
}) => {
  const [newColTitle, setNewColTitle] = useState('');
  const [creatingCol, setCreatingCol] = useState(false);
  const [tabFilter, setTabFilter] = useState('');
  const [selectedTabs, setSelectedTabs] = useState<Set<number>>(new Set());
  const [closeAfterDrop, setCloseAfterDrop] = useState(false);
  const [sidebarView, setSidebarView] = useState<'local' | 'remote'>('local');
  const [windowTabLimits, setWindowTabLimits] = useState<Record<number, number>>({});

  const compactMeta = STYLES[settings.styleId]?.monoMeta;

  const duplicateTabIds = useMemo(() => {
    const seen = new Set<string>();
    const dupes: number[] = [];
    for (const win of openWindows) {
      for (const tab of win.tabs) {
        const key = tab.url.replace(/\/+$/, '').toLowerCase();
        if (seen.has(key)) {
          if (!tab.pinned) dupes.push(tab.id);
        } else {
          seen.add(key);
        }
      }
    }
    return dupes;
  }, [openWindows]);

  const handleCloseDuplicates = async () => {
    if (duplicateTabIds.length === 0) return;
    await closeBrowserTabs(duplicateTabIds, { excludePinned: true });
    onRefreshTabs();
    onNotify(`Closed ${duplicateTabIds.length} duplicate open tab(s)`);
  };

  const handleDropOpenTab = async (
    colId: string,
    payload: { title: string; url: string; favIconUrl?: string; tabId?: number },
  ) => {
    await onAddBookmark(colId, {
      title: payload.title,
      url: payload.url,
      favicon: payload.favIconUrl,
    });
    if (closeAfterDrop && payload.tabId !== undefined) {
      await closeBrowserTabs([payload.tabId], { excludePinned: settings.excludePinnedOnClose });
      onRefreshTabs();
    }
    onNotify(`Saved "${payload.title}" to collection`);
  };

  const toggleSelectTab = (tabId: number) => {
    setSelectedTabs((prev) => {
      const next = new Set(prev);
      if (next.has(tabId)) next.delete(tabId);
      else next.add(tabId);
      return next;
    });
  };

  const handleCreateCol = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColTitle.trim()) return;
    onAddCollection({ title: newColTitle.trim() });
    setNewColTitle('');
    setCreatingCol(false);
  };

  const q = tabFilter.trim().toLowerCase();

  return (
    <div className="max-w-[1440px] mx-auto px-4 py-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 items-start" style={{ gap: 'var(--dy-gap)' }}>
        {/* Left Rail: Spaces & Recent Sessions */}
        <aside className="lg:col-span-2 dy-card space-y-4">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider px-1" style={{ color: 'var(--dy-muted)' }}>
              Spaces
            </div>
            {workspaces.map((ws) => {
              const active = ws.id === activeWorkspaceId;
              const colCount = allCollections.filter((c) => c.workspaceId === ws.id).length;
              return (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => onSelectWorkspace(ws.id)}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer"
                  style={{
                    background: active ? 'var(--dy-surface)' : 'transparent',
                    color: active ? 'var(--dy-accent)' : 'var(--dy-text)',
                    border: active ? '1px solid var(--dy-border)' : '1px solid transparent',
                    fontWeight: active ? 600 : 400,
                  }}
                >
                  <span className="truncate">{ws.name}</span>
                  <span className="font-mono text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                    {colCount}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--dy-border)' }}>
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--dy-muted)' }}>
                Sessions
              </span>
              <button
                type="button"
                onClick={onOpenSessionsDrawer}
                className="text-[11px] cursor-pointer"
                style={{ color: 'var(--dy-accent)' }}
              >
                All ({sessions.length})
              </button>
            </div>
            {sessions.length === 0 ? (
              <p className="text-xs px-1" style={{ color: 'var(--dy-muted)' }}>
                No sessions yet. Click Save Session to snapshot open tabs.
              </p>
            ) : (
              <div className="space-y-1.5">
                {sessions.slice(0, 6).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onRestoreSession(s.id)}
                    title="Click to restore session"
                    className="w-full dy-surface px-2.5 py-1.5 text-left flex items-center justify-between gap-2 text-xs hover:border-[var(--dy-accent)] transition cursor-pointer"
                  >
                    <span className="truncate">{s.name}</span>
                    <span className="font-mono text-[11px] shrink-0" style={{ color: 'var(--dy-accent-2)' }}>
                      {s.tabCount}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Center Pane: Toby Collections */}
        <main className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {creatingCol ? (
                <form onSubmit={handleCreateCol} className="flex items-center gap-1.5">
                  <input
                    autoFocus
                    value={newColTitle}
                    onChange={(e) => setNewColTitle(e.target.value)}
                    placeholder="New collection..."
                    className="dy-input text-xs px-2.5 py-1.5 w-48"
                  />
                  <button type="submit" className="dy-btn-primary text-xs px-3 py-1.5 cursor-pointer">
                    Create
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreatingCol(false)}
                    className="dy-btn-secondary text-xs px-2 py-1.5 cursor-pointer"
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setCreatingCol(true)}
                  className="dy-btn-primary text-xs px-3 py-1.5 flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>New Collection</span>
                </button>
              )}
            </div>

            <div style={{ color: 'var(--dy-muted)' }} className="text-xs">
              <DockyardCheckbox
                checked={closeAfterDrop}
                onChange={setCloseAfterDrop}
                label="Close tab after dragging into collection"
              />
            </div>
          </div>

          {collections.length === 0 ? (
            <div className="dy-card text-center py-12 space-y-2">
              <Archive className="w-8 h-8 mx-auto opacity-50" />
              <div className="text-sm font-medium">No collections in this Space yet</div>
              <p className="text-xs" style={{ color: 'var(--dy-muted)' }}>
                Create a collection above, then drag any open tab from the right sidebar directly into it.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {collections.map((col) => (
                <BookmarkCollectionCard
                  key={col.id}
                  collection={{ ...col, displayLayout: col.displayLayout === 'list' ? 'tiles' : col.displayLayout }}
                  workspaces={workspaces}
                  compactMeta={compactMeta}
                  defaultLazy={settings.defaultLazyRestore}
                  onAddBookmark={onAddBookmark}
                  onUpdateBookmark={onUpdateBookmark}
                  onRemoveBookmark={onRemoveBookmark}
                  onMoveBookmark={onMoveBookmark}
                  onUpdateCollection={onUpdateCollection}
                  onDeleteCollection={onDeleteCollection}
                  onDuplicateCollection={onDuplicateCollection}
                  onMoveCollectionToWorkspace={onMoveCollectionToWorkspace}
                  onOpenImportTabs={onOpenImportTabs}
                  onReorderCollection={onReorderCollection}
                  onSortItems={onSortItems}
                  onDropOpenTab={handleDropOpenTab}
                  onNotify={onNotify}
                />
              ))}
            </div>
          )}
        </main>

        {/* Right Sidebar: Live Open Tabs (This Device & Other Devices) */}
        <aside className="lg:col-span-3 dy-card space-y-3 lg:sticky lg:top-20 max-h-[82vh] flex flex-col">
          <div className="space-y-2 pb-2 border-b" style={{ borderColor: 'var(--dy-border)' }}>
            <div className="flex items-center justify-between gap-2">
              <div
                className="flex items-center p-0.5 rounded-lg border text-[11px]"
                style={{ background: 'var(--dy-surface)', borderColor: 'var(--dy-border)' }}
              >
                <button
                  type="button"
                  onClick={() => setSidebarView('local')}
                  className="px-2 py-1 rounded-md cursor-pointer font-medium transition"
                  style={{
                    background: sidebarView === 'local' ? 'var(--dy-accent)' : 'transparent',
                    color: sidebarView === 'local' ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
                  }}
                >
                  Open Tabs
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarView('remote')}
                  className="px-2 py-1 rounded-md cursor-pointer font-medium transition flex items-center gap-1"
                  style={{
                    background: sidebarView === 'remote' ? 'var(--dy-accent)' : 'transparent',
                    color: sidebarView === 'remote' ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
                  }}
                >
                  <Laptop className="w-3 h-3" />
                  <span>Devices ({remoteDevices.length})</span>
                </button>
              </div>
              {sidebarView === 'local' && duplicateTabIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleCloseDuplicates}
                  title="Close duplicate open tabs"
                  className="text-[11px] px-2 py-1 rounded-md flex items-center gap-1 cursor-pointer"
                  style={{ background: 'var(--dy-surface)', color: 'var(--dy-accent)', border: '1px solid var(--dy-border)' }}
                >
                  <CopyX className="w-3 h-3" />
                  <span>-{duplicateTabIds.length}</span>
                </button>
              )}
            </div>
            <p className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
              {sidebarView === 'local'
                ? 'Drag any open tab onto a collection'
                : 'Live tabs synced from your other browsers & PCs'}
            </p>
          </div>

          <input
            type="text"
            value={tabFilter}
            onChange={(e) => setTabFilter(e.target.value)}
            placeholder={sidebarView === 'local' ? 'Filter open tabs...' : 'Filter remote device tabs...'}
            className="dy-input text-xs px-2.5 py-1.5 w-full"
          />

          <div className="flex-1 overflow-y-auto space-y-3 pr-0.5">
            {sidebarView === 'remote' ? (
              remoteDevices.length === 0 ? (
                <div className="text-xs text-center py-8 space-y-1.5" style={{ color: 'var(--dy-muted)' }}>
                  <Laptop className="w-6 h-6 mx-auto opacity-50" />
                  <div>No other devices synced yet.</div>
                  <div className="text-[11px]">
                    Link Chrome, Firefox, Mac, or Windows in <strong>Settings → Sync & Devices</strong> using a{' '}
                    <code>DY1:</code> Sync Key.
                  </div>
                </div>
              ) : (
                remoteDevices.map((dev) => {
                  const devTabs = dev.windows
                    .flatMap((w) => w.tabs)
                    .filter((t) => !q || t.title.toLowerCase().includes(q) || t.url.toLowerCase().includes(q));
                  return (
                    <div key={dev.deviceId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{dev.deviceName}</div>
                          <div className="text-[10px] font-mono" style={{ color: 'var(--dy-muted)' }}>
                            {dev.tabCount} tabs · {new Date(dev.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const built = await buildSavedSession({
                              name: `${dev.deviceName} · Snapshot`,
                              kind: 'imported',
                              windows: dev.windows,
                              tags: ['other-device', dev.browser],
                            });
                            if (built) {
                              built.originDeviceName = dev.deviceName;
                              built.originBrowser = dev.browser;
                              await saveSessionValidated(built);
                              await onReload();
                              onNotify(`Saved ${dev.deviceName}'s tabs into Session Vault`);
                            }
                          }}
                          className="text-[10px] px-2 py-1 rounded border cursor-pointer shrink-0"
                          style={{ background: 'var(--dy-surface)', borderColor: 'var(--dy-border)', color: 'var(--dy-accent)' }}
                        >
                          Save Session
                        </button>
                      </div>
                      {devTabs.map((tab, idx) => (
                        <button
                          key={`${dev.deviceId}_${idx}`}
                          type="button"
                          onClick={() =>
                            createTabSmart({ url: tab.url, title: tab.title, active: true, lazy: false })
                          }
                          className="w-full dy-surface p-2 flex items-center gap-2 text-left hover:border-[var(--dy-accent)] transition cursor-pointer"
                        >
                          <FaviconImg url={tab.url} cachedFavicon={tab.favIconUrl} sizeClass="w-4 h-4" />
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-medium truncate">{tab.title}</div>
                            <div className="text-[11px] truncate" style={{ color: 'var(--dy-muted)' }}>
                              {getHostname(tab.url)}
                            </div>
                          </div>
                          <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
                        </button>
                      ))}
                    </div>
                  );
                })
              )
            ) : openWindows.length === 0 ? (
              <div className="text-xs text-center py-8" style={{ color: 'var(--dy-muted)' }}>
                No other open tabs detected.
              </div>
            ) : (
              openWindows.map((win, idx) => {
                const visibleTabs = win.tabs.filter(
                  (t) =>
                    !q ||
                    t.title.toLowerCase().includes(q) ||
                    t.url.toLowerCase().includes(q),
                );
                if (visibleTabs.length === 0) return null;

                const limit = windowTabLimits[win.windowId] ?? SIDEBAR_TAB_SLICE;
                const slicedTabs = visibleTabs.slice(0, limit);
                const hiddenCount = Math.max(0, visibleTabs.length - slicedTabs.length);

                return (
                  <div key={win.windowId} className="space-y-1.5">
                    <div
                      className="flex items-center justify-between text-[11px] font-semibold px-1"
                      style={{ color: 'var(--dy-muted)' }}
                    >
                      <span>
                        Window {idx + 1} {win.focused ? '(Active)' : ''}
                      </span>
                      <span className="font-mono">{visibleTabs.length}</span>
                    </div>

                    {slicedTabs.map((tab) => {
                      const checked = selectedTabs.has(tab.id);
                      return (
                        <div
                          key={tab.id}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData(
                              'application/x-dockyard-tab',
                              JSON.stringify({
                                title: tab.title,
                                url: tab.url,
                                favIconUrl: tab.favIconUrl,
                                tabId: tab.id,
                              }),
                            );
                          }}
                          className="group dy-surface p-2 flex items-center gap-2 cursor-grab active:cursor-grabbing hover:border-[var(--dy-accent)] transition"
                        >
                          <DockyardCheckbox
                            checked={checked}
                            onChange={() => toggleSelectTab(tab.id)}
                            stopPropagation
                          />
                          <GripVertical className="w-3 h-3 shrink-0 opacity-40" />
                          <FaviconImg url={tab.url} cachedFavicon={tab.favIconUrl} sizeClass="w-4 h-4" />
                          <button
                            type="button"
                            onClick={() => focusBrowserTab(tab.id, tab.windowId)}
                            className="flex-1 min-w-0 text-left cursor-pointer"
                            title="Jump to open tab"
                          >
                            <div className="text-xs font-medium truncate flex items-center gap-1">
                              {tab.pinned && <Pin className="w-2.5 h-2.5 shrink-0" style={{ color: 'var(--dy-accent)' }} />}
                              <span className="truncate">{tab.title}</span>
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[11px] truncate" style={{ color: 'var(--dy-muted)' }}>
                                {getHostname(tab.url)}
                              </span>
                              {tab.groupTitle && (
                                <span
                                  className="text-[10px] px-1 rounded border shrink-0"
                                  style={{ borderColor: 'var(--dy-accent-2)', color: 'var(--dy-accent-2)' }}
                                >
                                  {tab.groupTitle}
                                </span>
                              )}
                            </div>
                          </button>

                          {/* Quick Save to first collection or Close tab */}
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition shrink-0">
                            {collections[0] && (
                              <button
                                type="button"
                                title={`Quick save to "${collections[0].title}"`}
                                onClick={() =>
                                  handleDropOpenTab(collections[0].id, {
                                    title: tab.title,
                                    url: tab.url,
                                    favIconUrl: tab.favIconUrl,
                                    tabId: tab.id,
                                  })
                                }
                                className="p-1 rounded cursor-pointer"
                                style={{ color: 'var(--dy-accent)' }}
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Close tab"
                              onClick={async () => {
                                await closeBrowserTabs([tab.id]);
                                onRefreshTabs();
                              }}
                              className="p-1 rounded cursor-pointer"
                              style={{ color: 'var(--dy-muted)' }}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {hiddenCount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setWindowTabLimits((prev) => ({
                            ...prev,
                            [win.windowId]: limit + SIDEBAR_TAB_SLICE,
                          }))
                        }
                        className="w-full dy-btn-secondary py-1.5 text-[11px] cursor-pointer"
                      >
                        Show {Math.min(SIDEBAR_TAB_SLICE, hiddenCount)} more ({hiddenCount} remaining)
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--dy-border)' }}>
            {selectedTabs.size > 0 ? (
              <button
                type="button"
                onClick={() => {
                  onOpenSaveSession(Array.from(selectedTabs));
                  setSelectedTabs(new Set());
                }}
                className="w-full dy-btn-primary text-xs py-2 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Anchor className="w-3.5 h-3.5" />
                <span>Save {selectedTabs.size} Selected Tabs</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenSaveSession()}
                className="w-full dy-btn-primary text-xs py-2 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Anchor className="w-3.5 h-3.5" />
                <span>Save Session</span>
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
