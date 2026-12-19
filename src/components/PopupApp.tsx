import React, { useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderPlus,
  Layers,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useDockyardStore } from '@/store/useDockyardStore';
import {
  closeBrowserTabs,
  getBrowserApi,
  getHostname,
  isRestorableUrl,
  openDockyardDashboardTab,
} from '@/lib/browser-api';
import {
  captureAndSaveSession,
  formatDefaultSessionName,
  restoreSessionById,
} from '@/lib/sessions';
import { exportSessionsToJson, triggerFileDownload } from '@/lib/import-export';
import { DockyardSelect, type DockyardSelectOption } from '@/components/ui/DockyardSelect';
import { DockyardCheckbox } from '@/components/ui/DockyardCheckbox';
import { FaviconImg } from '@/components/ui/FaviconImg';

type PopupTab = 'bookmark' | 'open-tabs' | 'sessions';

const ACCENT_SWATCHES = [
  '#38BDF8',
  '#2DD4BF',
  '#34D399',
  '#F59E0B',
  '#FB923C',
  '#7AA2F7',
  '#A78BFA',
  '#F43F5E',
];

const INITIAL_TAB_SLICE = 60;

export const PopupApp: React.FC = () => {
  const store = useDockyardStore();
  const [popupTab, setPopupTab] = useState<PopupTab>('bookmark');
  const [status, setStatus] = useState<string | null>(null);

  // Quick bookmark search drawer in popup
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState('');

  // Active tab state
  const [activeTab, setActiveTab] = useState<{
    id?: number;
    windowId?: number;
    title: string;
    url: string;
    favIconUrl?: string;
  } | null>(null);
  const [bmTitle, setBmTitle] = useState('');
  const [bmNote, setBmNote] = useState('');
  const [bmTags, setBmTags] = useState('');
  const [showExtraFields, setShowExtraFields] = useState(false);

  // Shared Target Page & Block selection (used by both Save Tab & Open Tabs)
  const [targetWsId, setTargetWsId] = useState('');
  const [targetColId, setTargetColId] = useState('');

  // Inline "+ Create New Block" & "+ New Page" states
  const [creatingBlock, setCreatingBlock] = useState(false);
  const [newBlockTitle, setNewBlockTitle] = useState('');
  const [newBlockColor, setNewBlockColor] = useState('#38BDF8');
  const [creatingPage, setCreatingPage] = useState(false);
  const [newPageName, setNewPageName] = useState('');

  // Selective Open Tabs picker state
  const [tabScope, setTabScope] = useState<'current' | 'all'>('current');
  const [openTabFilter, setOpenTabFilter] = useState('');
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>('__all__');
  const [selectedTabIds, setSelectedTabIds] = useState<Set<number>>(new Set());
  const [closeSavedTabs, setCloseSavedTabs] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_TAB_SLICE);

  // Quick session state
  const [sessionName, setSessionName] = useState(() => formatDefaultSessionName('manual'));
  const [closeAfterSession, setCloseAfterSession] = useState(false);

  useEffect(() => {
    const api = getBrowserApi();
    api?.tabs?.query?.({ active: true, currentWindow: true }).then((tabs) => {
      const t = tabs[0];
      if (t?.url && isRestorableUrl(t.url)) {
        setActiveTab({
          id: t.id,
          windowId: t.windowId,
          title: t.title || t.url,
          url: t.url,
          favIconUrl: t.favIconUrl,
        });
        setBmTitle(t.title || t.url);
      } else if (t?.windowId !== undefined) {
        setActiveTab({
          id: t.id,
          windowId: t.windowId,
          title: '',
          url: '',
        });
      }
    });
  }, []);

  // Initialize target workspace
  useEffect(() => {
    if (!targetWsId && store.workspaces.length > 0) {
      setTargetWsId(store.workspaces[0].id);
    }
  }, [store.workspaces, targetWsId]);

  const wsCollections = useMemo(
    () => store.collections.filter((c) => c.workspaceId === targetWsId),
    [store.collections, targetWsId],
  );

  // Keep targetColId synced with selected workspace
  useEffect(() => {
    if (wsCollections.length === 0) {
      setTargetColId('');
      return;
    }
    if (!wsCollections.some((c) => c.id === targetColId)) {
      setTargetColId(wsCollections[0].id);
    }
  }, [wsCollections, targetColId]);

  // Duplicate check for active tab
  const duplicateInCollection = useMemo(() => {
    if (!activeTab?.url) return null;
    const key = activeTab.url.replace(/\/+$/, '').toLowerCase();
    for (const col of store.collections) {
      if (col.items.some((bm) => bm.url.replace(/\/+$/, '').toLowerCase() === key)) {
        return col.title;
      }
    }
    return null;
  }, [activeTab?.url, store.collections]);

  // Workspace & Collection options for DockyardSelect
  const workspaceOptions: DockyardSelectOption[] = useMemo(
    () =>
      store.workspaces.map((ws) => ({
        value: ws.id,
        label: ws.name,
        badge: `${store.collections.filter((c) => c.workspaceId === ws.id).length}`,
      })),
    [store.workspaces, store.collections],
  );

  const collectionOptions: DockyardSelectOption[] = useMemo(
    () =>
      wsCollections.map((col) => ({
        value: col.id,
        label: col.title,
        colorDot: col.color || '#38BDF8',
        badge: `${col.items.length}`,
      })),
    [wsCollections],
  );

  // Open Tabs computation (handles 500+ tabs smoothly!)
  const scopedTabs = useMemo(() => {
    const currentWinId = activeTab?.windowId;
    const wins =
      tabScope === 'current' && currentWinId !== undefined
        ? store.openWindows.filter((w) => w.windowId === currentWinId)
        : store.openWindows;
    return wins.flatMap((w) => w.tabs);
  }, [store.openWindows, tabScope, activeTab?.windowId]);

  const availableGroups = useMemo(() => {
    const set = new Set<string>();
    for (const t of scopedTabs) {
      if (t.groupTitle) set.add(t.groupTitle);
    }
    return Array.from(set);
  }, [scopedTabs]);

  const filteredOpenTabs = useMemo(() => {
    const q = openTabFilter.trim().toLowerCase();
    return scopedTabs.filter((t) => {
      if (selectedGroupFilter !== '__all__' && t.groupTitle !== selectedGroupFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.url.toLowerCase().includes(q) ||
        (t.groupTitle && t.groupTitle.toLowerCase().includes(q))
      );
    });
  }, [scopedTabs, openTabFilter, selectedGroupFilter]);

  useEffect(() => {
    setVisibleLimit(INITIAL_TAB_SLICE);
  }, [openTabFilter, tabScope, selectedGroupFilter]);

  // Quick Bookmark Search results
  const quickSearchResults = useMemo(() => {
    const q = quickSearchQuery.trim().toLowerCase();
    if (!q) return [];
    const matches: Array<{ id: string; title: string; url: string; favicon?: string; colTitle: string }> = [];
    for (const col of store.collections) {
      for (const bm of col.items) {
        if (
          bm.title.toLowerCase().includes(q) ||
          bm.url.toLowerCase().includes(q) ||
          col.title.toLowerCase().includes(q) ||
          bm.tags.some((tag) => tag.toLowerCase().includes(q))
        ) {
          matches.push({
            id: bm.id,
            title: bm.title,
            url: bm.url,
            favicon: bm.favicon,
            colTitle: col.title,
          });
          if (matches.length >= 25) return matches;
        }
      }
    }
    return matches;
  }, [quickSearchQuery, store.collections]);

  const handleCreatePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPageName.trim()) return;
    const created = await store.addWorkspace(newPageName.trim());
    if (created) {
      setTargetWsId(created.id);
      setNewPageName('');
      setCreatingPage(false);
      setCreatingBlock(true);
      setStatus(`Created page "${created.name}" — now create a block inside it.`);
    }
  };

  const handleCreateBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBlockTitle.trim()) return;
    const created = await store.addCollection({
      title: newBlockTitle.trim(),
      color: newBlockColor,
      workspaceId: targetWsId || store.workspaces[0]?.id,
    });
    if (created) {
      setTargetColId(created.id);
      setNewBlockTitle('');
      setCreatingBlock(false);
      setStatus(`Created block "${created.title}"`);
    }
  };

  const handleSaveCurrentTab = async () => {
    if (!activeTab?.url) return;
    let colId = targetColId;
    if (!colId && creatingBlock && newBlockTitle.trim()) {
      const created = await store.addCollection({
        title: newBlockTitle.trim(),
        color: newBlockColor,
        workspaceId: targetWsId || store.workspaces[0]?.id,
      });
      colId = created.id;
      setTargetColId(colId);
      setCreatingBlock(false);
      setNewBlockTitle('');
    }
    if (!colId) {
      setStatus('Create or select a Bookmark Block first.');
      return;
    }

    const tags = bmTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    await store.addBookmarkToCollection(colId, {
      title: bmTitle.trim() || activeTab.title || activeTab.url,
      url: activeTab.url,
      favicon: activeTab.favIconUrl,
      note: bmNote.trim() || undefined,
      tags,
    });

    const colName = store.collections.find((c) => c.id === colId)?.title || 'block';
    setBmNote('');
    setBmTags('');
    setStatus(`Saved to "${colName}"!`);
  };

  const toggleTabId = (id: number) => {
    setSelectedTabIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedTabIds((prev) => {
      const next = new Set(prev);
      for (const t of filteredOpenTabs) next.add(t.id);
      return next;
    });
  };

  const handleSaveSelectedOpenTabs = async () => {
    const pickedTabs = scopedTabs.filter((t) => selectedTabIds.has(t.id));
    if (pickedTabs.length === 0) {
      setStatus('Select at least one open tab to bookmark.');
      return;
    }

    let colId = targetColId;
    let colTitle = store.collections.find((c) => c.id === colId)?.title || 'block';

    if (creatingBlock && newBlockTitle.trim()) {
      const created = await store.addCollection({
        title: newBlockTitle.trim(),
        color: newBlockColor,
        workspaceId: targetWsId || store.workspaces[0]?.id,
      });
      colId = created.id;
      colTitle = created.title;
      setTargetColId(colId);
      setCreatingBlock(false);
      setNewBlockTitle('');
    }

    if (!colId) {
      setStatus('Create or select a Bookmark Block first.');
      return;
    }

    const addedCount = await store.addBookmarksBatchToCollection(
      colId,
      pickedTabs.map((t) => ({
        title: t.title,
        url: t.url,
        favicon: t.favIconUrl,
        tags: t.groupTitle ? [t.groupTitle.toLowerCase()] : [],
      })),
      { dedupe: true },
    );

    if (closeSavedTabs) {
      await closeBrowserTabs(
        pickedTabs.map((t) => t.id),
        { excludePinned: store.settings.excludePinnedOnClose },
      );
      store.refreshOpenTabs();
    }

    setSelectedTabIds(new Set());
    const skipped = pickedTabs.length - addedCount;
    setStatus(
      skipped > 0
        ? `Saved ${addedCount} tab(s) to "${colTitle}" (${skipped} duplicate skipped)`
        : `Saved ${addedCount} tab(s) to "${colTitle}"!`,
    );
  };

  const handleQuickSaveSession = async (scope: 'current' | 'all') => {
    const saved = await captureAndSaveSession({
      name: sessionName.trim() || formatDefaultSessionName('manual'),
      scope,
      closeAfterSave: closeAfterSession,
      excludePinned: store.settings.excludePinnedOnClose,
      kind: 'manual',
    });
    if (saved) {
      await store.reloadAll();
      setStatus(`Saved "${saved.name}" (${saved.tabCount} tabs)`);
    } else {
      setStatus('No restorable tabs found in window.');
    }
  };

  const renderTargetPicker = () => (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider px-0.5" style={{ color: 'var(--dy-muted)' }}>
            Page
          </div>
          <DockyardSelect
            value={targetWsId}
            options={workspaceOptions}
            onChange={(val) => {
              setTargetWsId(val);
              setCreatingPage(false);
            }}
            placeholder="Choose page..."
            createActionLabel="New Page"
            onCreateAction={() => {
              setCreatingPage(true);
              setCreatingBlock(false);
            }}
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--dy-muted)' }}>
              Bookmark Block
            </span>
            <button
              type="button"
              onClick={() => {
                setCreatingBlock((v) => !v);
                setCreatingPage(false);
              }}
              className="text-[10px] font-medium inline-flex items-center gap-0.5 cursor-pointer hover:underline"
              style={{ color: 'var(--dy-accent)' }}
            >
              <Plus className="w-2.5 h-2.5" />
              <span>New</span>
            </button>
          </div>
          <DockyardSelect
            value={targetColId}
            options={collectionOptions}
            onChange={(val) => {
              setTargetColId(val);
              setCreatingBlock(false);
            }}
            placeholder={wsCollections.length === 0 ? 'Create a block...' : 'Choose block...'}
            searchable={wsCollections.length > 6}
            createActionLabel="Create New Block"
            onCreateAction={() => {
              setCreatingBlock(true);
              setCreatingPage(false);
            }}
            align="right"
          />
        </div>
      </div>

      {/* Inline New Page Form */}
      {creatingPage && (
        <form
          onSubmit={handleCreatePage}
          className="dy-surface p-2.5 space-y-2 border"
          style={{ borderColor: 'var(--dy-accent)' }}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--dy-accent)' }}>
            <span className="flex items-center gap-1">
              <Layers className="w-3 h-3" />
              New Page
            </span>
            <button type="button" onClick={() => setCreatingPage(false)} className="cursor-pointer opacity-75 hover:opacity-100">
              <X className="w-3 h-3" />
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              autoFocus
              type="text"
              value={newPageName}
              onChange={(e) => setNewPageName(e.target.value)}
              placeholder="e.g. Work, AI Tools..."
              className="dy-input flex-1 px-2.5 py-1.5 text-xs"
            />
            <button type="submit" className="dy-btn-primary px-3 py-1.5 text-xs cursor-pointer">
              Create
            </button>
          </div>
        </form>
      )}

      {/* Inline Create New Block / Widget Form */}
      {creatingBlock && (
        <form
          onSubmit={handleCreateBlock}
          className="dy-surface p-2.5 space-y-2 border"
          style={{ borderColor: 'var(--dy-accent)' }}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--dy-accent)' }}>
            <span className="flex items-center gap-1">
              <FolderPlus className="w-3 h-3" />
              Create New Bookmark Block
            </span>
            <button type="button" onClick={() => setCreatingBlock(false)} className="cursor-pointer opacity-75 hover:opacity-100">
              <X className="w-3 h-3" />
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              autoFocus
              type="text"
              value={newBlockTitle}
              onChange={(e) => setNewBlockTitle(e.target.value)}
              placeholder="Block name (e.g. Design Refs)..."
              className="dy-input flex-1 px-2.5 py-1.5 text-xs"
            />
            <button type="submit" className="dy-btn-primary px-3 py-1.5 text-xs cursor-pointer shrink-0">
              Create
            </button>
          </div>
          <div className="flex items-center justify-between gap-1.5 pt-0.5">
            <span className="text-[10px]" style={{ color: 'var(--dy-muted)' }}>
              Accent
            </span>
            <div className="flex items-center gap-1.5">
              {ACCENT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setNewBlockColor(hex)}
                  className="w-4 h-4 rounded-full cursor-pointer transition hover:scale-110"
                  style={{
                    background: hex,
                    boxShadow: newBlockColor === hex ? '0 0 0 2px var(--dy-text)' : undefined,
                  }}
                />
              ))}
            </div>
          </div>
        </form>
      )}
    </div>
  );

  const visibleTabs = filteredOpenTabs.slice(0, visibleLimit);
  const remainingTabsCount = Math.max(0, filteredOpenTabs.length - visibleTabs.length);

  return (
    <div className="w-[410px] dy-app-bg p-3.5 space-y-3 text-xs">
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 border-b" style={{ borderColor: 'var(--dy-border)' }}>
        <div className="flex items-center gap-2.5">
          <img
            src="/icon/icon-96.png"
            alt="Dockyard"
            className="w-7 h-7 rounded-lg shadow-sm object-contain"
          />
          <div>
            <div className="font-bold text-sm leading-tight">Dockyard</div>
            <div className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
              {store.totalOpenTabs} open tabs · {store.sessions.length} sessions
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            title="Quick Search Bookmarks"
            onClick={() => {
              setQuickSearchOpen((v) => !v);
              setQuickSearchQuery('');
            }}
            className="dy-btn-secondary p-1.5 cursor-pointer"
            style={
              quickSearchOpen
                ? { borderColor: 'var(--dy-accent)', color: 'var(--dy-accent)' }
                : undefined
            }
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => openDockyardDashboardTab()}
            className="dy-btn-secondary px-2.5 py-1.5 flex items-center gap-1 cursor-pointer"
          >
            <span>Board</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Quick Bookmark Search Panel */}
      {quickSearchOpen && (
        <div className="dy-card !p-2.5 space-y-2">
          <div className="flex items-center gap-2 px-2 py-1 dy-surface">
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--dy-accent)' }} />
            <input
              autoFocus
              type="text"
              value={quickSearchQuery}
              onChange={(e) => setQuickSearchQuery(e.target.value)}
              placeholder="Search your saved bookmarks..."
              className="flex-1 bg-transparent outline-none text-xs"
              style={{ color: 'var(--dy-text)' }}
            />
            {quickSearchQuery && (
              <button type="button" onClick={() => setQuickSearchQuery('')} className="cursor-pointer opacity-60 hover:opacity-100">
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          {quickSearchQuery.trim() && (
            <div className="max-h-44 overflow-y-auto space-y-1">
              {quickSearchResults.length === 0 ? (
                <div className="text-center py-3 text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                  No matching bookmarks
                </div>
              ) : (
                quickSearchResults.map((bm) => (
                  <a
                    key={bm.id}
                    href={bm.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="dy-surface px-2 py-1.5 flex items-center gap-2 hover:border-[var(--dy-accent)] transition"
                  >
                    <FaviconImg url={bm.url} cachedFavicon={bm.favicon} sizeClass="w-3.5 h-3.5" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{bm.title}</div>
                      <div className="text-[10px] truncate" style={{ color: 'var(--dy-muted)' }}>
                        {bm.colTitle} · {getHostname(bm.url)}
                      </div>
                    </div>
                  </a>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Mode Tabs */}
      <div
        className="grid grid-cols-3 p-0.5 rounded-lg border text-[11px] font-medium"
        style={{ background: 'var(--dy-surface)', borderColor: 'var(--dy-border)' }}
      >
        {(
          [
            ['bookmark', 'Save Tab', BookmarkPlus],
            ['open-tabs', `Open Tabs`, Layers],
            ['sessions', 'Sessions', Anchor],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = popupTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setPopupTab(id);
                setStatus(null);
              }}
              className="py-1.5 px-2 rounded-md flex items-center justify-center gap-1.5 transition cursor-pointer"
              style={{
                background: active ? 'var(--dy-accent)' : 'transparent',
                color: active ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
              }}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {status && (
        <div
          className="px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2"
          style={{ background: 'var(--dy-surface)', borderColor: 'var(--dy-accent)' }}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--dy-accent)' }} />
            <span className="truncate">{status}</span>
          </span>
          <button type="button" onClick={() => setStatus(null)} className="opacity-65 hover:opacity-100 cursor-pointer">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* TAB 1: Bookmark Current Active Tab */}
      {popupTab === 'bookmark' && (
        <div className="dy-card space-y-3 !p-3">
          {activeTab?.url ? (
            <>
              <div className="flex items-start gap-2.5">
                <FaviconImg url={activeTab.url} cachedFavicon={activeTab.favIconUrl} sizeClass="w-5 h-5 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1">
                  <input
                    type="text"
                    value={bmTitle}
                    onChange={(e) => setBmTitle(e.target.value)}
                    placeholder="Bookmark title..."
                    className="dy-input w-full px-2.5 py-1.5 text-xs font-medium"
                  />
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <span className="text-[11px] truncate" style={{ color: 'var(--dy-muted)' }}>
                      {getHostname(activeTab.url)}
                    </span>
                    {duplicateInCollection && (
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded border shrink-0"
                        style={{
                          background: 'var(--dy-surface)',
                          borderColor: 'var(--dy-accent-2)',
                          color: 'var(--dy-accent-2)',
                        }}
                      >
                        In "{duplicateInCollection}"
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {renderTargetPicker()}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowExtraFields((v) => !v)}
                  className="text-[11px] cursor-pointer hover:underline"
                  style={{ color: 'var(--dy-muted)' }}
                >
                  {showExtraFields ? 'Hide note & tags' : '+ Add note or tags'}
                </button>
                {showExtraFields && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={bmNote}
                      onChange={(e) => setBmNote(e.target.value)}
                      placeholder="Short note..."
                      className="dy-input px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={bmTags}
                      onChange={(e) => setBmTags(e.target.value)}
                      placeholder="tags, comma..."
                      className="dy-input px-2.5 py-1.5 text-xs"
                    />
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleSaveCurrentTab}
                className="w-full dy-btn-primary py-2 px-3 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Save Bookmark</span>
              </button>
            </>
          ) : (
            <div className="py-5 text-center space-y-2" style={{ color: 'var(--dy-muted)' }}>
              <div>This browser page cannot be bookmarked directly.</div>
              <button
                type="button"
                onClick={() => setPopupTab('open-tabs')}
                className="dy-btn-primary px-3 py-1.5 text-xs cursor-pointer"
              >
                Pick from Open Tabs ({store.totalOpenTabs})
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Selective Multi-Tab Bookmarking (Start.me style active tabs picker) */}
      {popupTab === 'open-tabs' && (
        <div className="dy-card space-y-2.5 !p-3">
          {/* Scope & Search */}
          <div className="flex items-center justify-between gap-2">
            <div
              className="inline-flex p-0.5 rounded-lg border text-[11px]"
              style={{ background: 'var(--dy-surface)', borderColor: 'var(--dy-border)' }}
            >
              <button
                type="button"
                onClick={() => setTabScope('current')}
                className="px-2 py-0.5 rounded-md cursor-pointer font-medium transition"
                style={{
                  background: tabScope === 'current' ? 'var(--dy-accent)' : 'transparent',
                  color: tabScope === 'current' ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
                }}
              >
                This Window
              </button>
              <button
                type="button"
                onClick={() => setTabScope('all')}
                className="px-2 py-0.5 rounded-md cursor-pointer font-medium transition"
                style={{
                  background: tabScope === 'all' ? 'var(--dy-accent)' : 'transparent',
                  color: tabScope === 'all' ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
                }}
              >
                All ({store.totalOpenTabs})
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={selectAllFiltered}
                className="cursor-pointer hover:underline font-medium"
                style={{ color: 'var(--dy-accent)' }}
              >
                Select {filteredOpenTabs.length}
              </button>
              {selectedTabIds.size > 0 && (
                <>
                  <span style={{ color: 'var(--dy-muted)' }}>·</span>
                  <button
                    type="button"
                    onClick={() => setSelectedTabIds(new Set())}
                    className="cursor-pointer hover:underline"
                    style={{ color: 'var(--dy-muted)' }}
                  >
                    Clear
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--dy-muted)' }}
            />
            <input
              type="text"
              value={openTabFilter}
              onChange={(e) => setOpenTabFilter(e.target.value)}
              placeholder={`Filter ${scopedTabs.length} open tabs by title or URL...`}
              className="dy-input w-full pl-8 pr-3 py-1.5 text-xs"
            />
          </div>

          {availableGroups.length > 0 && (
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedGroupFilter('__all__')}
                className="text-[10px] px-2 py-0.5 rounded-full border shrink-0 cursor-pointer"
                style={{
                  background: selectedGroupFilter === '__all__' ? 'var(--dy-accent)' : 'var(--dy-surface)',
                  color: selectedGroupFilter === '__all__' ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
                  borderColor: 'var(--dy-border)',
                }}
              >
                All Groups
              </button>
              {availableGroups.map((grp) => (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setSelectedGroupFilter(grp)}
                  className="text-[10px] px-2 py-0.5 rounded-full border shrink-0 cursor-pointer"
                  style={{
                    background: selectedGroupFilter === grp ? 'var(--dy-accent)' : 'var(--dy-surface)',
                    color: selectedGroupFilter === grp ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
                    borderColor: 'var(--dy-border)',
                  }}
                >
                  {grp}
                </button>
              ))}
            </div>
          )}

          {/* Checkable Open Tabs List */}
          <div className="max-h-[190px] overflow-y-auto space-y-1 pr-0.5">
            {visibleTabs.length === 0 ? (
              <div className="py-6 text-center text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                No matching open tabs.
              </div>
            ) : (
              <>
                {visibleTabs.map((tab) => {
                  const isChecked = selectedTabIds.has(tab.id);
                  return (
                    <div
                      key={tab.id}
                      onClick={() => toggleTabId(tab.id)}
                      className="dy-surface px-2 py-1.5 flex items-center gap-2 cursor-pointer transition hover:border-[var(--dy-accent)]"
                      style={
                        isChecked
                          ? {
                              borderColor: 'var(--dy-accent)',
                              background: 'color-mix(in srgb, var(--dy-accent) 12%, var(--dy-surface))',
                            }
                          : undefined
                      }
                    >
                      <DockyardCheckbox
                        checked={isChecked}
                        onChange={() => toggleTabId(tab.id)}
                        stopPropagation
                      />
                      <FaviconImg url={tab.url} cachedFavicon={tab.favIconUrl} sizeClass="w-3.5 h-3.5" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium flex items-center gap-1">
                          {tab.pinned && <Pin className="w-2.5 h-2.5 shrink-0" style={{ color: 'var(--dy-accent)' }} />}
                          <span className="truncate">{tab.title}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px]" style={{ color: 'var(--dy-muted)' }}>
                          <span className="truncate">{getHostname(tab.url)}</span>
                          {tab.groupTitle && (
                            <span
                              className="px-1 rounded border shrink-0"
                              style={{ borderColor: 'var(--dy-accent-2)', color: 'var(--dy-accent-2)' }}
                            >
                              {tab.groupTitle}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {remainingTabsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((n) => n + INITIAL_TAB_SLICE)}
                    className="w-full dy-btn-secondary py-1.5 text-[11px] cursor-pointer"
                  >
                    Show {Math.min(INITIAL_TAB_SLICE, remainingTabsCount)} more ({remainingTabsCount} remaining)
                  </button>
                )}
              </>
            )}
          </div>

          <div className="pt-1 border-t space-y-2.5" style={{ borderColor: 'var(--dy-border)' }}>
            {renderTargetPicker()}

            <DockyardCheckbox
              checked={closeSavedTabs}
              onChange={setCloseSavedTabs}
              label="Close saved tabs after bookmarking (keeps pinned)"
              labelClassName="text-[11px]"
            />

            <button
              type="button"
              disabled={selectedTabIds.size === 0}
              onClick={handleSaveSelectedOpenTabs}
              className="w-full dy-btn-primary py-2 px-3 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {creatingBlock && newBlockTitle.trim()
                  ? `Create "${newBlockTitle.trim()}" & Save ${selectedTabIds.size} Tab(s)`
                  : `Bookmark ${selectedTabIds.size} Selected Tab(s)`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: Quick Save & Recent Sessions */}
      {popupTab === 'sessions' && (
        <div className="space-y-2.5">
          <div className="dy-card space-y-2.5 !p-3">
            <div className="font-semibold flex items-center gap-1.5">
              <Anchor className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent-2)' }} />
              <span>Quick Save Session</span>
            </div>
            <input
              type="text"
              value={sessionName}
              onChange={(e) => setSessionName(e.target.value)}
              className="dy-input w-full px-2.5 py-1.5 text-xs"
              placeholder="Session name..."
            />
            <DockyardCheckbox
              checked={closeAfterSession}
              onChange={setCloseAfterSession}
              label="Close tabs after saving (keeps pinned)"
              labelClassName="text-[11px]"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleQuickSaveSession('current')}
                className="dy-btn-primary py-1.5 px-2 cursor-pointer"
              >
                Current Window
              </button>
              <button
                type="button"
                onClick={() => handleQuickSaveSession('all')}
                className="dy-btn-secondary py-1.5 px-2 cursor-pointer"
              >
                All Windows
              </button>
            </div>
          </div>

          {store.sessions.length > 0 && (
            <div className="space-y-1.5">
              <div
                className="text-[10px] font-semibold uppercase tracking-wider px-0.5"
                style={{ color: 'var(--dy-muted)' }}
              >
                Recent Sessions
              </div>
              {store.sessions.slice(0, 4).map((s) => (
                <div
                  key={s.id}
                  className="dy-surface px-2.5 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">{s.name}</div>
                    <div className="text-[11px] font-mono" style={{ color: 'var(--dy-muted)' }}>
                      {s.tabCount} tabs · {s.windowCount}w
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="Lazy Restore"
                      onClick={async () => {
                        const n = await restoreSessionById(s.id, {
                          target: 'new-windows',
                          lazy: store.settings.defaultLazyRestore,
                        });
                        setStatus(`Restored ${n} tab(s)`);
                      }}
                      className="dy-btn-primary p-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      title="Export Session JSON"
                      onClick={() => {
                        const safe = s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'session';
                        triggerFileDownload(`${safe}.dockyard-session.json`, exportSessionsToJson([s]));
                        setStatus('Session JSON exported');
                      }}
                      className="dy-btn-secondary p-1.5 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
