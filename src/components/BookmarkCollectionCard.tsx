import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Copy,
  CopyCheck,
  CopyPlus,
  ExternalLink,
  GripVertical,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getHostname, openUrlsBatch } from '@/lib/browser-api';
import {
  DND_MIME_BOOKMARK,
  DND_MIME_COLLECTION,
  type BookmarkDragPayload,
  type CollectionDragPayload,
} from '@/lib/dnd';
import { FaviconImg } from '@/components/ui/FaviconImg';
import type {
  BookmarkCollection,
  BookmarkDisplayLayout,
  BookmarkItem,
  IconSize,
  Workspace,
} from '@/types/schema';

interface BookmarkCollectionCardProps {
  collection: BookmarkCollection;
  workspaces?: Workspace[];
  compactMeta?: boolean;
  defaultLazy: boolean;
  onAddBookmark: (
    colId: string,
    input: { title: string; url: string; favicon?: string; note?: string; tags?: string[] },
  ) => Promise<void> | void;
  onUpdateBookmark?: (
    colId: string,
    bookmarkId: string,
    patch: { title?: string; url?: string; note?: string; tags?: string[] },
  ) => Promise<void> | void;
  onRemoveBookmark: (colId: string, bookmarkId: string) => void;
  onMoveBookmark?: (
    sourceColId: string,
    bookmarkId: string,
    targetColId: string,
    targetBookmarkId?: string,
  ) => Promise<void> | void;
  onUpdateCollection: (colId: string, patch: Partial<BookmarkCollection>) => void;
  onDeleteCollection: (colId: string) => void;
  onDuplicateCollection?: (colId: string) => void;
  onMoveCollectionToWorkspace?: (colId: string, targetWorkspaceId: string) => void;
  onOpenImportTabs?: (colId: string) => void;
  onReorderCollection?: (workspaceId: string, sourceColId: string, targetColId: string) => void;
  onSortItems: (colId: string, by: 'title-asc' | 'newest' | 'dedupe') => void;
  onDropOpenTab?: (colId: string, payload: { title: string; url: string; favIconUrl?: string; tabId?: number }) => void;
  onNotify: (msg: string) => void;
}

const LAYOUT_OPTIONS: Array<{ id: BookmarkDisplayLayout; label: string }> = [
  { id: 'list', label: 'List' },
  { id: 'icons', label: 'Icons' },
  { id: 'tiles', label: 'Tiles' },
  { id: 'cloud', label: 'Cloud' },
];

const ICON_SIZE_OPTIONS: Array<{ id: IconSize; label: string }> = [
  { id: 'sm', label: 'S' },
  { id: 'md', label: 'M' },
  { id: 'lg', label: 'L' },
  { id: 'none', label: 'Off' },
];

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

export const BookmarkCollectionCard: React.FC<BookmarkCollectionCardProps> = ({
  collection,
  workspaces,
  compactMeta,
  defaultLazy,
  onAddBookmark,
  onUpdateBookmark,
  onRemoveBookmark,
  onMoveBookmark,
  onUpdateCollection,
  onDeleteCollection,
  onDuplicateCollection,
  onMoveCollectionToWorkspace,
  onOpenImportTabs,
  onReorderCollection,
  onSortItems,
  onDropOpenTab,
  onNotify,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');

  // Inline collection rename state
  const [renamingCol, setRenamingCol] = useState(false);
  const [colTitleDraft, setColTitleDraft] = useState(collection.title);

  // Inline bookmark edit state
  const [editingBmId, setEditingBmId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editTags, setEditTags] = useState('');

  // Drag state
  const [dragOver, setDragOver] = useState<'none' | 'tab-or-bm' | 'collection'>('none');
  const [dragOverBmId, setDragOverBmId] = useState<string | null>(null);

  useEffect(() => {
    setColTitleDraft(collection.title);
  }, [collection.title]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    await onAddBookmark(collection.id, {
      title: title.trim() || getHostname(url.trim()),
      url: url.trim(),
      note: note.trim() || undefined,
    });
    setTitle('');
    setUrl('');
    setNote('');
    setAdding(false);
  };

  const startEditingBookmark = (bm: BookmarkItem) => {
    setEditingBmId(bm.id);
    setEditTitle(bm.title);
    setEditUrl(bm.url);
    setEditNote(bm.note || '');
    setEditTags((bm.tags || []).join(', '));
  };

  const handleEditBookmarkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBmId || !onUpdateBookmark) return;
    const tags = editTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    await onUpdateBookmark(collection.id, editingBmId, {
      title: editTitle,
      url: editUrl,
      note: editNote,
      tags,
    });
    setEditingBmId(null);
  };

  const handleRenameCollectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = colTitleDraft.trim();
    if (next && next !== collection.title) {
      onUpdateCollection(collection.id, { title: next });
    }
    setRenamingCol(false);
  };

  const handleOpenAll = async (lazy: boolean) => {
    const urls = collection.items.filter((i) => !i.isDivider).map((i) => ({ url: i.url, title: i.title }));
    if (urls.length === 0) return;
    const count = await openUrlsBatch(urls, { lazy, newWindow: false });
    onNotify(`Opened ${count} tab(s) from "${collection.title}"${lazy ? ' (Lazy mode)' : ''}`);
  };

  const handleCardDragStart = (e: React.DragEvent) => {
    const payload: CollectionDragPayload = {
      collectionId: collection.id,
      workspaceId: collection.workspaceId,
    };
    e.dataTransfer.setData(DND_MIME_COLLECTION, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleBookmarkDragStart = (e: React.DragEvent, bookmarkId: string) => {
    e.stopPropagation();
    const payload: BookmarkDragPayload = {
      sourceColId: collection.id,
      bookmarkId,
    };
    e.dataTransfer.setData(DND_MIME_BOOKMARK, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleCardDragOver = (e: React.DragEvent) => {
    const types = e.dataTransfer.types;
    if (types.includes(DND_MIME_COLLECTION)) {
      e.preventDefault();
      setDragOver('collection');
    } else if (types.includes(DND_MIME_BOOKMARK) || types.includes('application/x-dockyard-tab')) {
      e.preventDefault();
      setDragOver('tab-or-bm');
    }
  };

  const handleCardDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver('none');
    setDragOverBmId(null);

    const colRaw = e.dataTransfer.getData(DND_MIME_COLLECTION);
    if (colRaw && onReorderCollection) {
      try {
        const data = JSON.parse(colRaw) as CollectionDragPayload;
        if (data.workspaceId === collection.workspaceId && data.collectionId !== collection.id) {
          onReorderCollection(collection.workspaceId, data.collectionId, collection.id);
        }
      } catch {
        // ignore invalid payload
      }
      return;
    }

    const bmRaw = e.dataTransfer.getData(DND_MIME_BOOKMARK);
    if (bmRaw && onMoveBookmark) {
      try {
        const data = JSON.parse(bmRaw) as BookmarkDragPayload;
        void onMoveBookmark(data.sourceColId, data.bookmarkId, collection.id);
      } catch {
        // ignore invalid payload
      }
      return;
    }

    const tabRaw = e.dataTransfer.getData('application/x-dockyard-tab');
    if (tabRaw && onDropOpenTab) {
      try {
        const data = JSON.parse(tabRaw) as { title: string; url: string; favIconUrl?: string; tabId?: number };
        onDropOpenTab(collection.id, data);
      } catch {
        // ignore invalid drag data
      }
    }
  };

  const handleBookmarkDrop = (e: React.DragEvent, targetBookmarkId: string) => {
    const bmRaw = e.dataTransfer.getData(DND_MIME_BOOKMARK);
    if (!bmRaw || !onMoveBookmark) return;
    e.preventDefault();
    e.stopPropagation();
    setDragOver('none');
    setDragOverBmId(null);
    try {
      const data = JSON.parse(bmRaw) as BookmarkDragPayload;
      void onMoveBookmark(data.sourceColId, data.bookmarkId, collection.id, targetBookmarkId);
    } catch {
      // ignore invalid payload
    }
  };

  const renderFavicon = (bmUrl: string, fav?: string, fallbackSizeClass = 'w-4 h-4') => {
    if (collection.iconSize === 'none') return null;
    const sizeClass =
      collection.iconSize === 'lg'
        ? 'w-7 h-7'
        : collection.iconSize === 'md'
          ? 'w-5 h-5'
          : fallbackSizeClass;
    return <FaviconImg url={bmUrl} cachedFavicon={fav} sizeClass={sizeClass} />;
  };

  const otherWorkspaces = (workspaces ?? []).filter((w) => w.id !== collection.workspaceId);

  const items = collection.items.filter((i) => !i.isDivider);

  return (
    <div
      onDragOver={handleCardDragOver}
      onDragLeave={() => {
        setDragOver('none');
        setDragOverBmId(null);
      }}
      onDrop={handleCardDrop}
      className="dy-card relative flex flex-col gap-2.5"
      style={
        dragOver === 'collection'
          ? { borderColor: 'var(--dy-accent-2)', boxShadow: '0 0 0 2px var(--dy-accent-2)' }
          : dragOver === 'tab-or-bm'
            ? { borderColor: 'var(--dy-accent)', boxShadow: '0 0 0 2px var(--dy-accent)' }
            : undefined
      }
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between gap-2 ${collection.collapsed ? '' : 'pb-2 border-b'}`}
        style={{ borderColor: 'var(--dy-border)' }}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {onReorderCollection && (
            <span
              draggable
              onDragStart={handleCardDragStart}
              title="Drag to reorder collection"
              className="cursor-grab active:cursor-grabbing opacity-45 hover:opacity-100 transition shrink-0"
              style={{ color: 'var(--dy-muted)' }}
            >
              <GripVertical className="w-3.5 h-3.5" />
            </span>
          )}
          <button
            type="button"
            onClick={() => onUpdateCollection(collection.id, { collapsed: !collection.collapsed })}
            title={collection.collapsed ? 'Expand collection' : 'Collapse collection'}
            className="opacity-65 hover:opacity-100 cursor-pointer shrink-0"
            style={{ color: 'var(--dy-muted)' }}
          >
            {collection.collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ background: collection.color || 'var(--dy-accent)' }}
          />
          {renamingCol ? (
            <form onSubmit={handleRenameCollectionSubmit} className="flex items-center gap-1 flex-1 min-w-0">
              <input
                autoFocus
                type="text"
                value={colTitleDraft}
                onChange={(e) => setColTitleDraft(e.target.value)}
                onBlur={handleRenameCollectionSubmit}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setColTitleDraft(collection.title);
                    setRenamingCol(false);
                  }
                }}
                className="dy-input text-xs px-2 py-0.5 flex-1 min-w-0"
              />
            </form>
          ) : (
            <h3
              onDoubleClick={() => {
                setColTitleDraft(collection.title);
                setRenamingCol(true);
              }}
              title="Double-click to rename collection"
              className="text-xs font-semibold truncate cursor-text"
            >
              {collection.title}
            </h3>
          )}
          <span
            className={`text-[11px] px-1.5 py-0.5 rounded shrink-0 ${compactMeta ? 'font-mono' : ''}`}
            style={{ background: 'var(--dy-surface)', color: 'var(--dy-muted)' }}
          >
            {items.length}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => handleOpenAll(defaultLazy)}
              title={defaultLazy ? 'Open All Tabs (Lazy / Low RAM)' : 'Open All Tabs'}
              className="text-[11px] px-2 py-0.5 rounded-md font-medium cursor-pointer transition hover:opacity-90"
              style={{
                background: 'var(--dy-surface)',
                color: 'var(--dy-accent)',
                border: '1px solid var(--dy-border)',
              }}
            >
              Open All
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (collection.collapsed) onUpdateCollection(collection.id, { collapsed: false });
              setAdding((v) => !v);
            }}
            title="Add Bookmark"
            className="p-1 rounded-md cursor-pointer transition hover:opacity-100 opacity-75"
            style={{ color: 'var(--dy-muted)' }}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              title="Block Options"
              className="p-1 rounded-md cursor-pointer transition hover:opacity-100 opacity-75"
              style={{ color: 'var(--dy-muted)' }}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
            {menuOpen && (
              <div
                className="absolute right-0 mt-1 w-56 rounded-xl border p-1.5 z-30 shadow-2xl space-y-1 text-xs"
                style={{ background: 'var(--dy-card-solid)', borderColor: 'var(--dy-border)' }}
              >
                <div className="px-2 py-1 text-[11px] font-medium" style={{ color: 'var(--dy-muted)' }}>
                  Display Style
                </div>
                <div className="grid grid-cols-2 gap-1 px-1 pb-1">
                  {LAYOUT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onUpdateCollection(collection.id, { displayLayout: opt.id });
                        setMenuOpen(false);
                      }}
                      className="px-2 py-1 rounded-md text-left cursor-pointer transition"
                      style={{
                        background:
                          collection.displayLayout === opt.id ? 'var(--dy-accent)' : 'var(--dy-surface)',
                        color:
                          collection.displayLayout === opt.id ? 'var(--dy-accent-text)' : 'var(--dy-text)',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="px-2 pt-1 text-[11px] font-medium" style={{ color: 'var(--dy-muted)' }}>
                  Icon Size
                </div>
                <div className="grid grid-cols-4 gap-1 px-1 pb-1">
                  {ICON_SIZE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onUpdateCollection(collection.id, { iconSize: opt.id });
                        setMenuOpen(false);
                      }}
                      className="px-1.5 py-1 rounded-md text-center font-mono text-[11px] cursor-pointer transition"
                      style={{
                        background:
                          (collection.iconSize || 'sm') === opt.id ? 'var(--dy-accent)' : 'var(--dy-surface)',
                        color:
                          (collection.iconSize || 'sm') === opt.id ? 'var(--dy-accent-text)' : 'var(--dy-text)',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="px-2 pt-1 text-[11px] font-medium" style={{ color: 'var(--dy-muted)' }}>
                  Accent Color
                </div>
                <div className="flex items-center justify-between gap-1 px-2 pb-1">
                  {ACCENT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => {
                        onUpdateCollection(collection.id, { color: hex });
                        setMenuOpen(false);
                      }}
                      title={hex}
                      className="w-4 h-4 rounded-full cursor-pointer transition hover:scale-110"
                      style={{
                        background: hex,
                        boxShadow: collection.color === hex ? '0 0 0 2px var(--dy-text)' : undefined,
                      }}
                    />
                  ))}
                </div>
                <div className="border-t my-1" style={{ borderColor: 'var(--dy-border)' }} />
                {onOpenImportTabs && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenImportTabs(collection.id);
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-[var(--dy-surface)] cursor-pointer text-left"
                  >
                    <Layers className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent)' }} />
                    <span>Add from Open Tabs</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setColTitleDraft(collection.title);
                    setRenamingCol(true);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-[var(--dy-surface)] cursor-pointer text-left"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Rename Block</span>
                </button>
                {onDuplicateCollection && (
                  <button
                    type="button"
                    onClick={() => {
                      onDuplicateCollection(collection.id);
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-[var(--dy-surface)] cursor-pointer text-left"
                  >
                    <CopyPlus className="w-3.5 h-3.5" />
                    <span>Duplicate Block</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    handleOpenAll(true);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-[var(--dy-surface)] cursor-pointer text-left"
                >
                  <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent-2)' }} />
                  <span>Open All (Lazy RAM)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSortItems(collection.id, 'title-asc');
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-[var(--dy-surface)] cursor-pointer text-left"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>Sort A → Z</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onSortItems(collection.id, 'dedupe');
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-[var(--dy-surface)] cursor-pointer text-left"
                >
                  <CopyCheck className="w-3.5 h-3.5" />
                  <span>Remove Duplicates</span>
                </button>
                {onMoveCollectionToWorkspace && otherWorkspaces.length > 0 && (
                  <>
                    <div className="border-t my-1" style={{ borderColor: 'var(--dy-border)' }} />
                    <div className="px-2 pt-0.5 text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1" style={{ color: 'var(--dy-muted)' }}>
                      <ArrowRightLeft className="w-2.5 h-2.5" />
                      <span>Move to Page</span>
                    </div>
                    <div className="flex flex-wrap gap-1 px-1.5 pb-1">
                      {otherWorkspaces.map((ws) => (
                        <button
                          key={ws.id}
                          type="button"
                          onClick={() => {
                            onMoveCollectionToWorkspace(collection.id, ws.id);
                            setMenuOpen(false);
                          }}
                          className="text-[11px] px-2 py-0.5 rounded-md border cursor-pointer hover:border-[var(--dy-accent)] transition"
                          style={{ background: 'var(--dy-surface)', borderColor: 'var(--dy-border)' }}
                        >
                          {ws.name}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <div className="border-t my-1" style={{ borderColor: 'var(--dy-border)' }} />
                <button
                  type="button"
                  onClick={() => {
                    onDeleteCollection(collection.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-[var(--dy-surface)] cursor-pointer text-left text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Block</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Inline Add Bookmark Form */}
      {!collection.collapsed && adding && (
        <form
          onSubmit={handleAddSubmit}
          className="p-2.5 rounded-lg border space-y-2"
          style={{ background: 'var(--dy-surface)', borderColor: 'var(--dy-border)' }}
        >
          <input
            autoFocus
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com"
            className="dy-input w-full text-xs px-2.5 py-1.5"
          />
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (optional)"
            className="dy-input w-full text-xs px-2.5 py-1.5"
          />
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Note (optional)"
              className="dy-input flex-1 text-xs px-2.5 py-1.5"
            />
            <button type="submit" className="dy-btn-primary text-xs px-3 py-1.5 cursor-pointer">
              Add
            </button>
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="dy-btn-secondary p-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      )}

      {/* Inline Edit Bookmark Form */}
      {!collection.collapsed && editingBmId && (
        <form
          onSubmit={handleEditBookmarkSubmit}
          className="p-2.5 rounded-lg border space-y-2"
          style={{ background: 'var(--dy-surface)', borderColor: 'var(--dy-accent)' }}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--dy-accent)' }}>
            <span>Edit Bookmark</span>
            <button type="button" onClick={() => setEditingBmId(null)} className="cursor-pointer opacity-75 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <input
            autoFocus
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            placeholder="Title"
            className="dy-input w-full text-xs px-2.5 py-1.5"
          />
          <input
            type="text"
            value={editUrl}
            onChange={(e) => setEditUrl(e.target.value)}
            placeholder="https://example.com"
            className="dy-input w-full text-xs px-2.5 py-1.5 font-mono"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <input
              type="text"
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              placeholder="Short note..."
              className="dy-input text-xs px-2.5 py-1.5"
            />
            <input
              type="text"
              value={editTags}
              onChange={(e) => setEditTags(e.target.value)}
              placeholder="Tags (comma separated)"
              className="dy-input text-xs px-2.5 py-1.5"
            />
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setEditingBmId(null)}
              className="dy-btn-secondary text-xs px-2.5 py-1 cursor-pointer"
            >
              Cancel
            </button>
            <button type="submit" className="dy-btn-primary text-xs px-3 py-1 cursor-pointer">
              Save
            </button>
          </div>
        </form>
      )}

      {/* Bookmarks Content (4 Start.me Display Layouts) */}
      {!collection.collapsed && (
        items.length === 0 ? (
          <div
            className="text-xs py-6 text-center rounded-lg border border-dashed"
            style={{ borderColor: 'var(--dy-border)', color: 'var(--dy-muted)' }}
          >
            Drop tabs or bookmarks here, or click <strong>+</strong> to add
          </div>
        ) : collection.displayLayout === 'icons' ? (
          <div className="grid grid-cols-3 gap-2">
            {items.map((bm) => (
              <div
                key={bm.id}
                draggable={Boolean(onMoveBookmark)}
                onDragStart={(e) => handleBookmarkDragStart(e, bm.id)}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes(DND_MIME_BOOKMARK)) {
                    e.preventDefault();
                    setDragOverBmId(bm.id);
                  }
                }}
                onDrop={(e) => handleBookmarkDrop(e, bm.id)}
                className="group relative dy-surface p-2 flex flex-col items-center text-center gap-1.5 hover:border-[var(--dy-accent)] transition"
                style={dragOverBmId === bm.id ? { borderColor: 'var(--dy-accent)' } : undefined}
              >
                <a
                  href={bm.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center gap-1.5 w-full min-w-0"
                  title={bm.note || bm.url}
                >
                  {renderFavicon(bm.url, bm.favicon, 'w-6 h-6')}
                  <span className="text-xs font-medium truncate w-full">{bm.title}</span>
                </a>
                <div className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 flex items-center gap-0.5 rounded px-0.5" style={{ background: 'var(--dy-bg)' }}>
                  {onUpdateBookmark && (
                    <button
                      type="button"
                      onClick={() => startEditingBookmark(bm)}
                      title="Edit bookmark"
                      className="p-0.5 cursor-pointer"
                      style={{ color: 'var(--dy-muted)' }}
                    >
                      <Pencil className="w-2.5 h-2.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemoveBookmark(collection.id, bm.id)}
                    title="Remove bookmark"
                    className="p-0.5 cursor-pointer"
                    style={{ color: 'var(--dy-muted)' }}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : collection.displayLayout === 'tiles' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {items.map((bm) => (
              <div
                key={bm.id}
                draggable={Boolean(onMoveBookmark)}
                onDragStart={(e) => handleBookmarkDragStart(e, bm.id)}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes(DND_MIME_BOOKMARK)) {
                    e.preventDefault();
                    setDragOverBmId(bm.id);
                  }
                }}
                onDrop={(e) => handleBookmarkDrop(e, bm.id)}
                className="group relative dy-surface p-2.5 flex items-center gap-2.5 hover:border-[var(--dy-accent)] transition"
                style={dragOverBmId === bm.id ? { borderColor: 'var(--dy-accent)' } : undefined}
              >
                <a
                  href={bm.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 flex-1 min-w-0"
                  title={bm.note || bm.url}
                >
                  {renderFavicon(bm.url, bm.favicon, 'w-5 h-5')}
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">{bm.title}</div>
                    <div
                      className={`text-[11px] truncate ${compactMeta ? 'font-mono' : ''}`}
                      style={{ color: 'var(--dy-muted)' }}
                    >
                      {bm.note || getHostname(bm.url)}
                    </div>
                  </div>
                </a>
                <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 shrink-0">
                  {onUpdateBookmark && (
                    <button
                      type="button"
                      onClick={() => startEditingBookmark(bm)}
                      title="Edit bookmark"
                      className="p-1 rounded cursor-pointer"
                      style={{ color: 'var(--dy-muted)' }}
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemoveBookmark(collection.id, bm.id)}
                    title="Remove bookmark"
                    className="p-1 rounded cursor-pointer"
                    style={{ color: 'var(--dy-muted)' }}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : collection.displayLayout === 'cloud' ? (
          <div className="flex flex-wrap gap-1.5">
            {items.map((bm) => (
              <span
                key={bm.id}
                draggable={Boolean(onMoveBookmark)}
                onDragStart={(e) => handleBookmarkDragStart(e, bm.id)}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes(DND_MIME_BOOKMARK)) {
                    e.preventDefault();
                    setDragOverBmId(bm.id);
                  }
                }}
                onDrop={(e) => handleBookmarkDrop(e, bm.id)}
                className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition"
                style={{
                  background: 'var(--dy-surface)',
                  borderColor: dragOverBmId === bm.id ? 'var(--dy-accent)' : 'var(--dy-border)',
                }}
              >
                <a
                  href={bm.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5"
                  title={bm.note || bm.url}
                >
                  {renderFavicon(bm.url, bm.favicon, 'w-3.5 h-3.5')}
                  <span className="font-medium">{bm.title}</span>
                </a>
                {onUpdateBookmark && (
                  <button
                    type="button"
                    onClick={() => startEditingBookmark(bm)}
                    title="Edit bookmark"
                    className="opacity-0 group-hover:opacity-100 cursor-pointer"
                    style={{ color: 'var(--dy-muted)' }}
                  >
                    <Pencil className="w-2.5 h-2.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onRemoveBookmark(collection.id, bm.id)}
                  title="Remove bookmark"
                  className="opacity-0 group-hover:opacity-100 cursor-pointer"
                  style={{ color: 'var(--dy-muted)' }}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        ) : (
          /* Default: List */
          <div className="space-y-0.5">
            {items.map((bm) => (
              <div
                key={bm.id}
                draggable={Boolean(onMoveBookmark)}
                onDragStart={(e) => handleBookmarkDragStart(e, bm.id)}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes(DND_MIME_BOOKMARK)) {
                    e.preventDefault();
                    setDragOverBmId(bm.id);
                  }
                }}
                onDrop={(e) => handleBookmarkDrop(e, bm.id)}
                className="group flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg transition hover:bg-[var(--dy-surface)]"
                style={
                  dragOverBmId === bm.id
                    ? { boxShadow: 'inset 0 2px 0 0 var(--dy-accent)' }
                    : undefined
                }
              >
                <a
                  href={bm.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 flex-1 min-w-0"
                  title={bm.note || bm.url}
                >
                  {renderFavicon(bm.url, bm.favicon, 'w-4 h-4')}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium truncate">{bm.title}</div>
                    {bm.note && (
                      <div className="text-[10px] truncate" style={{ color: 'var(--dy-muted)' }}>
                        {bm.note}
                      </div>
                    )}
                  </div>
                </a>
                <div className="flex items-center gap-1 shrink-0">
                  <span
                    className={`text-[11px] truncate max-w-[120px] hidden sm:inline ${compactMeta ? 'font-mono' : ''}`}
                    style={{ color: 'var(--dy-muted)' }}
                  >
                    {getHostname(bm.url)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(bm.url).catch(() => {});
                      onNotify(`Copied link for "${bm.title}"`);
                    }}
                    title="Copy URL"
                    className="opacity-0 group-hover:opacity-100 p-0.5 cursor-pointer"
                    style={{ color: 'var(--dy-muted)' }}
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  {onUpdateBookmark && (
                    <button
                      type="button"
                      onClick={() => startEditingBookmark(bm)}
                      title="Edit bookmark"
                      className="opacity-0 group-hover:opacity-100 p-0.5 cursor-pointer"
                      style={{ color: 'var(--dy-muted)' }}
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                  <a
                    href={bm.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="opacity-0 group-hover:opacity-80 p-0.5"
                    style={{ color: 'var(--dy-muted)' }}
                  >
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onRemoveBookmark(collection.id, bm.id)}
                    title="Remove bookmark"
                    className="opacity-0 group-hover:opacity-100 p-0.5 cursor-pointer"
                    style={{ color: 'var(--dy-muted)' }}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
};
