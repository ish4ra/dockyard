import React, { useEffect, useMemo, useState } from 'react';
import { BookmarkPlus, FolderPlus, Layers, Pin, Search, X } from 'lucide-react';
import { closeBrowserTabs, getHostname } from '@/lib/browser-api';
import { DockyardCheckbox } from '@/components/ui/DockyardCheckbox';
import { DockyardSelect, type DockyardSelectOption } from '@/components/ui/DockyardSelect';
import { FaviconImg } from '@/components/ui/FaviconImg';
import type { BookmarkCollection, LiveOpenWindow, Workspace } from '@/types/schema';

interface ImportOpenTabsModalProps {
  open: boolean;
  onClose: () => void;
  openWindows: LiveOpenWindow[];
  workspaces: Workspace[];
  collections: BookmarkCollection[];
  activeWorkspaceId: string;
  initialCollectionId?: string;
  defaultExcludePinned: boolean;
  onCreateCollection: (params: {
    title: string;
    color?: string;
    workspaceId?: string;
  }) => Promise<BookmarkCollection>;
  onAddBookmarksBatch: (
    colId: string,
    inputs: Array<{ title: string; url: string; favicon?: string; tags?: string[] }>,
    options?: { dedupe?: boolean },
  ) => Promise<number>;
  onRefreshTabs: () => void;
  onNotify: (msg: string) => void;
}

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

const SLICE_SIZE = 60;

export const ImportOpenTabsModal: React.FC<ImportOpenTabsModalProps> = ({
  open,
  onClose,
  openWindows,
  workspaces,
  collections,
  activeWorkspaceId,
  initialCollectionId,
  defaultExcludePinned,
  onCreateCollection,
  onAddBookmarksBatch,
  onRefreshTabs,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('__all__');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [targetMode, setTargetMode] = useState<'existing' | 'new'>('new');
  const [targetWsId, setTargetWsId] = useState(activeWorkspaceId);
  const [targetColId, setTargetColId] = useState(initialCollectionId || '');
  const [newColTitle, setNewColTitle] = useState('');
  const [newColColor, setNewColColor] = useState('#38BDF8');
  const [closeAfter, setCloseAfter] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(SLICE_SIZE);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setGroupFilter('__all__');
    setSelectedIds(new Set());
    setTargetWsId(activeWorkspaceId);
    setTargetMode(initialCollectionId ? 'existing' : 'new');
    setTargetColId(initialCollectionId || '');
    setNewColTitle('');
    setCloseAfter(false);
    setVisibleLimit(SLICE_SIZE);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, activeWorkspaceId, initialCollectionId, onClose]);

  const allTabs = useMemo(() => openWindows.flatMap((w) => w.tabs), [openWindows]);

  const groups = useMemo(() => {
    const s = new Set<string>();
    for (const t of allTabs) {
      if (t.groupTitle) s.add(t.groupTitle);
    }
    return Array.from(s);
  }, [allTabs]);

  const filteredTabs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allTabs.filter((t) => {
      if (groupFilter !== '__all__' && t.groupTitle !== groupFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.url.toLowerCase().includes(q) ||
        (t.groupTitle && t.groupTitle.toLowerCase().includes(q))
      );
    });
  }, [allTabs, query, groupFilter]);

  const wsCollections = useMemo(
    () => collections.filter((c) => c.workspaceId === targetWsId),
    [collections, targetWsId],
  );

  useEffect(() => {
    if (targetMode === 'existing' && wsCollections.length > 0 && !wsCollections.some((c) => c.id === targetColId)) {
      setTargetColId(wsCollections[0].id);
    }
  }, [targetMode, wsCollections, targetColId]);

  const wsOptions: DockyardSelectOption[] = useMemo(
    () => workspaces.map((w) => ({ value: w.id, label: w.name })),
    [workspaces],
  );

  const colOptions: DockyardSelectOption[] = useMemo(
    () =>
      wsCollections.map((c) => ({
        value: c.id,
        label: c.title,
        colorDot: c.color,
        badge: `${c.items.length}`,
      })),
    [wsCollections],
  );

  if (!open) return null;

  const toggleTab = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const picked = allTabs.filter((t) => selectedIds.has(t.id));
    if (picked.length === 0) return;

    setBusy(true);
    try {
      let colId = targetColId;
      let colTitle = collections.find((c) => c.id === colId)?.title || 'Collection';

      if (targetMode === 'new') {
        const created = await onCreateCollection({
          title: newColTitle.trim() || `Saved Tabs (${picked.length})`,
          color: newColColor,
          workspaceId: targetWsId,
        });
        colId = created.id;
        colTitle = created.title;
      }

      if (!colId) return;

      const added = await onAddBookmarksBatch(
        colId,
        picked.map((t) => ({
          title: t.title,
          url: t.url,
          favicon: t.favIconUrl,
          tags: t.groupTitle ? [t.groupTitle.toLowerCase()] : [],
        })),
        { dedupe: true },
      );

      if (closeAfter) {
        await closeBrowserTabs(
          picked.map((t) => t.id),
          { excludePinned: defaultExcludePinned },
        );
        onRefreshTabs();
      }

      onNotify(`Bookmarked ${added} open tab(s) into "${colTitle}"`);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const visibleTabs = filteredTabs.slice(0, visibleLimit);
  const remaining = Math.max(0, filteredTabs.length - visibleTabs.length);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden text-xs"
        style={{ background: 'var(--dy-card-solid)', borderColor: 'var(--dy-border)' }}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--dy-border)', background: 'var(--dy-surface)' }}
        >
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4" style={{ color: 'var(--dy-accent)' }} />
            <div>
              <h2 className="text-sm font-bold">Bookmark Selected Open Tabs</h2>
              <p className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                Pick only the active tabs you want and save them into a new or existing Bookmark Block
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="dy-btn-secondary p-1.5 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b space-y-2.5" style={{ borderColor: 'var(--dy-border)' }}>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--dy-muted)' }}
              />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Filter ${allTabs.length} open tabs by title, URL, or tab group...`}
                className="dy-input w-full pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedIds((prev) => {
                  const next = new Set(prev);
                  for (const t of filteredTabs) next.add(t.id);
                  return next;
                });
              }}
              className="dy-btn-secondary px-2.5 py-1.5 cursor-pointer"
            >
              Select Filtered ({filteredTabs.length})
            </button>
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="dy-btn-secondary px-2.5 py-1.5 cursor-pointer"
                style={{ color: 'var(--dy-muted)' }}
              >
                Clear ({selectedIds.size})
              </button>
            )}
          </div>

          {groups.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setGroupFilter('__all__')}
                className="text-[11px] px-2.5 py-0.5 rounded-full border cursor-pointer"
                style={{
                  background: groupFilter === '__all__' ? 'var(--dy-accent)' : 'var(--dy-surface)',
                  color: groupFilter === '__all__' ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
                  borderColor: 'var(--dy-border)',
                }}
              >
                All Groups
              </button>
              {groups.map((grp) => (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setGroupFilter(grp)}
                  className="text-[11px] px-2.5 py-0.5 rounded-full border cursor-pointer"
                  style={{
                    background: groupFilter === grp ? 'var(--dy-accent)' : 'var(--dy-surface)',
                    color: groupFilter === grp ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
                    borderColor: 'var(--dy-border)',
                  }}
                >
                  {grp}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Scrollable Tabs Picker */}
        <div className="flex-1 overflow-y-auto p-4 space-y-1.5 min-h-[180px]">
          {visibleTabs.length === 0 ? (
            <div className="py-10 text-center" style={{ color: 'var(--dy-muted)' }}>
              No restorable open tabs match your filter.
            </div>
          ) : (
            <>
              {visibleTabs.map((tab) => {
                const checked = selectedIds.has(tab.id);
                return (
                  <div
                    key={tab.id}
                    onClick={() => toggleTab(tab.id)}
                    className="dy-surface px-3 py-2 flex items-center gap-2.5 cursor-pointer transition hover:border-[var(--dy-accent)]"
                    style={
                      checked
                        ? {
                            borderColor: 'var(--dy-accent)',
                            background: 'color-mix(in srgb, var(--dy-accent) 12%, var(--dy-surface))',
                          }
                        : undefined
                    }
                  >
                    <DockyardCheckbox checked={checked} onChange={() => toggleTab(tab.id)} stopPropagation />
                    <FaviconImg url={tab.url} cachedFavicon={tab.favIconUrl} sizeClass="w-4 h-4" />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate flex items-center gap-1">
                        {tab.pinned && <Pin className="w-2.5 h-2.5 shrink-0" style={{ color: 'var(--dy-accent)' }} />}
                        <span className="truncate">{tab.title}</span>
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--dy-muted)' }}>
                        {getHostname(tab.url)}
                      </div>
                    </div>
                    {tab.groupTitle && (
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded border shrink-0"
                        style={{ borderColor: 'var(--dy-accent-2)', color: 'var(--dy-accent-2)' }}
                      >
                        {tab.groupTitle}
                      </span>
                    )}
                  </div>
                );
              })}
              {remaining > 0 && (
                <button
                  type="button"
                  onClick={() => setVisibleLimit((n) => n + SLICE_SIZE)}
                  className="w-full dy-btn-secondary py-2 cursor-pointer"
                >
                  Show {Math.min(SLICE_SIZE, remaining)} more ({remaining} remaining)
                </button>
              )}
            </>
          )}
        </div>

        {/* Destination Block Footer */}
        <div
          className="p-4 border-t space-y-3"
          style={{ borderColor: 'var(--dy-border)', background: 'var(--dy-surface)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="inline-flex p-0.5 rounded-lg border text-[11px]"
              style={{ background: 'var(--dy-bg)', borderColor: 'var(--dy-border)' }}
            >
              <button
                type="button"
                onClick={() => setTargetMode('new')}
                className="px-2.5 py-1 rounded-md cursor-pointer font-medium flex items-center gap-1"
                style={{
                  background: targetMode === 'new' ? 'var(--dy-accent)' : 'transparent',
                  color: targetMode === 'new' ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
                }}
              >
                <FolderPlus className="w-3 h-3" />
                <span>Create New Block</span>
              </button>
              <button
                type="button"
                onClick={() => setTargetMode('existing')}
                className="px-2.5 py-1 rounded-md cursor-pointer font-medium"
                style={{
                  background: targetMode === 'existing' ? 'var(--dy-accent)' : 'transparent',
                  color: targetMode === 'existing' ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
                }}
              >
                Add to Existing Block
              </button>
            </div>

            <div className="w-44">
              <DockyardSelect value={targetWsId} options={wsOptions} onChange={setTargetWsId} align="right" placement="top" />
            </div>
          </div>

          {targetMode === 'new' ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={newColTitle}
                onChange={(e) => setNewColTitle(e.target.value)}
                placeholder="New block title (e.g. Research Tabs)..."
                className="dy-input flex-1 min-w-[200px] px-3 py-1.5 text-xs"
              />
              <div className="flex items-center gap-1.5">
                {ACCENT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setNewColColor(hex)}
                    className="w-4 h-4 rounded-full cursor-pointer transition hover:scale-110"
                    style={{
                      background: hex,
                      boxShadow: newColColor === hex ? '0 0 0 2px var(--dy-text)' : undefined,
                    }}
                  />
                ))}
              </div>
            </div>
          ) : (
            <DockyardSelect
              value={targetColId}
              options={colOptions}
              onChange={setTargetColId}
              placeholder={wsCollections.length === 0 ? 'No blocks in this page — switch to Create New Block' : 'Choose block...'}
              searchable={wsCollections.length > 6}
              placement="top"
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <DockyardCheckbox
              checked={closeAfter}
              onChange={setCloseAfter}
              label="Close bookmarked tabs (keeps pinned)"
            />
            <div className="flex items-center gap-2">
              <button type="button" onClick={onClose} className="dy-btn-secondary px-3 py-1.5 cursor-pointer">
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || selectedIds.size === 0 || (targetMode === 'existing' && !targetColId)}
                className="dy-btn-primary px-4 py-1.5 flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>
                  {busy
                    ? 'Saving...'
                    : `Save ${selectedIds.size} Tab${selectedIds.size === 1 ? '' : 's'}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
