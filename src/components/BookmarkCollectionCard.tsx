import React, { useState } from 'react';
import {
  ArrowUpDown,
  CopyCheck,
  ExternalLink,
  Grid2x2,
  LayoutList,
  MoreHorizontal,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { getFaviconUrl, getHostname, openUrlsBatch } from '@/lib/browser-api';
import type { BookmarkCollection, BookmarkDisplayLayout } from '@/types/schema';

interface BookmarkCollectionCardProps {
  collection: BookmarkCollection;
  compactMeta?: boolean;
  defaultLazy: boolean;
  onAddBookmark: (
    colId: string,
    input: { title: string; url: string; favicon?: string; note?: string },
  ) => Promise<void> | void;
  onRemoveBookmark: (colId: string, bookmarkId: string) => void;
  onUpdateCollection: (colId: string, patch: Partial<BookmarkCollection>) => void;
  onDeleteCollection: (colId: string) => void;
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

export const BookmarkCollectionCard: React.FC<BookmarkCollectionCardProps> = ({
  collection,
  compactMeta,
  defaultLazy,
  onAddBookmark,
  onRemoveBookmark,
  onUpdateCollection,
  onDeleteCollection,
  onSortItems,
  onDropOpenTab,
  onNotify,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    await onAddBookmark(collection.id, {
      title: title.trim() || getHostname(url.trim()),
      url: url.trim(),
    });
    setTitle('');
    setUrl('');
    setAdding(false);
  };

  const handleOpenAll = async (lazy: boolean) => {
    const urls = collection.items.filter((i) => !i.isDivider).map((i) => ({ url: i.url, title: i.title }));
    if (urls.length === 0) return;
    const count = await openUrlsBatch(urls, { lazy, newWindow: false });
    onNotify(`Opened ${count} tab(s) from "${collection.title}"${lazy ? ' (Lazy mode)' : ''}`);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('application/x-dockyard-tab')) {
      e.preventDefault();
      setDragOver(true);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const raw = e.dataTransfer.getData('application/x-dockyard-tab');
    if (!raw || !onDropOpenTab) return;
    try {
      const data = JSON.parse(raw) as { title: string; url: string; favIconUrl?: string; tabId?: number };
      onDropOpenTab(collection.id, data);
    } catch {
      // ignore invalid drag data
    }
  };

  const renderFavicon = (bmUrl: string, fav?: string, sizeClass = 'w-4 h-4') => {
    const src = getFaviconUrl(bmUrl, fav);
    const letter = (getHostname(bmUrl)[0] || '?').toUpperCase();
    if (!src) {
      return (
        <span
          className={`${sizeClass} rounded flex items-center justify-center text-[10px] font-bold shrink-0`}
          style={{ background: 'var(--dy-surface)', color: 'var(--dy-accent)' }}
        >
          {letter}
        </span>
      );
    }
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        className={`${sizeClass} rounded-sm shrink-0 object-contain`}
        onError={(e) => {
          (e.currentTarget as HTMLImageElement).style.display = 'none';
        }}
      />
    );
  };

  const items = collection.items.filter((i) => !i.isDivider);

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className="dy-card relative flex flex-col gap-2.5"
      style={dragOver ? { borderColor: 'var(--dy-accent)', boxShadow: '0 0 0 2px var(--dy-accent)' } : undefined}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between gap-2 pb-2 border-b"
        style={{ borderColor: 'var(--dy-border)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ background: collection.color || 'var(--dy-accent)' }}
          />
          <h3 className="text-xs font-semibold truncate">{collection.title}</h3>
          <span
            className={`text-[11px] px-1.5 py-0.5 rounded ${compactMeta ? 'font-mono' : ''}`}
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
            onClick={() => setAdding((v) => !v)}
            title="Add Bookmark"
            className="p-1 rounded-md cursor-pointer transition hover:opacity-100 opacity-75"
            style={{ color: 'var(--dy-muted)' }}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              title="Collection Options"
              className="p-1 rounded-md cursor-pointer transition hover:opacity-100 opacity-75"
              style={{ color: 'var(--dy-muted)' }}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>
            {menuOpen && (
              <div
                className="absolute right-0 mt-1 w-48 rounded-xl border p-1.5 z-30 shadow-xl space-y-1 text-xs"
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
                <div className="border-t my-1" style={{ borderColor: 'var(--dy-border)' }} />
                <button
                  type="button"
                  onClick={() => {
                    handleOpenAll(true);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:opacity-90 cursor-pointer text-left"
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
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:opacity-90 cursor-pointer text-left"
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
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:opacity-90 cursor-pointer text-left"
                >
                  <CopyCheck className="w-3.5 h-3.5" />
                  <span>Remove Duplicates</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteCollection(collection.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md cursor-pointer text-left text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Collection</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Inline Add Bookmark Form */}
      {adding && (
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
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title (optional)"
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

      {/* Bookmarks Content (4 Start.me Display Layouts) */}
      {items.length === 0 ? (
        <div
          className="text-xs py-6 text-center rounded-lg border border-dashed"
          style={{ borderColor: 'var(--dy-border)', color: 'var(--dy-muted)' }}
        >
          Drop tabs here or click <strong>+</strong> to add bookmarks
        </div>
      ) : collection.displayLayout === 'icons' ? (
        <div className="grid grid-cols-3 gap-2">
          {items.map((bm) => (
            <div
              key={bm.id}
              className="group relative dy-surface p-2 flex flex-col items-center text-center gap-1.5 hover:border-[var(--dy-accent)] transition"
            >
              <a
                href={bm.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-1.5 w-full min-w-0"
              >
                {renderFavicon(bm.url, bm.favicon, 'w-6 h-6')}
                <span className="text-xs font-medium truncate w-full">{bm.title}</span>
              </a>
              <button
                type="button"
                onClick={() => onRemoveBookmark(collection.id, bm.id)}
                className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 p-0.5 rounded cursor-pointer"
                style={{ background: 'var(--dy-bg)', color: 'var(--dy-muted)' }}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      ) : collection.displayLayout === 'tiles' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {items.map((bm) => (
            <div
              key={bm.id}
              className="group relative dy-surface p-2.5 flex items-center gap-2.5 hover:border-[var(--dy-accent)] transition"
            >
              <a
                href={bm.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 flex-1 min-w-0"
              >
                {renderFavicon(bm.url, bm.favicon, 'w-5 h-5')}
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{bm.title}</div>
                  <div
                    className={`text-[11px] truncate ${compactMeta ? 'font-mono' : ''}`}
                    style={{ color: 'var(--dy-muted)' }}
                  >
                    {getHostname(bm.url)}
                  </div>
                </div>
              </a>
              <button
                type="button"
                onClick={() => onRemoveBookmark(collection.id, bm.id)}
                className="opacity-0 group-hover:opacity-100 p-1 rounded cursor-pointer"
                style={{ color: 'var(--dy-muted)' }}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      ) : collection.displayLayout === 'cloud' ? (
        <div className="flex flex-wrap gap-1.5">
          {items.map((bm) => (
            <span
              key={bm.id}
              className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition"
              style={{ background: 'var(--dy-surface)', borderColor: 'var(--dy-border)' }}
            >
              <a
                href={bm.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5"
              >
                {renderFavicon(bm.url, bm.favicon, 'w-3.5 h-3.5')}
                <span className="font-medium">{bm.title}</span>
              </a>
              <button
                type="button"
                onClick={() => onRemoveBookmark(collection.id, bm.id)}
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
              className="group flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg transition hover:bg-[var(--dy-surface)]"
            >
              <a
                href={bm.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 flex-1 min-w-0"
              >
                {renderFavicon(bm.url, bm.favicon, 'w-4 h-4')}
                <span className="text-xs font-medium truncate">{bm.title}</span>
              </a>
              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`text-[11px] truncate max-w-[120px] hidden sm:inline ${compactMeta ? 'font-mono' : ''}`}
                  style={{ color: 'var(--dy-muted)' }}
                >
                  {getHostname(bm.url)}
                </span>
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
                  className="opacity-0 group-hover:opacity-100 p-0.5 cursor-pointer"
                  style={{ color: 'var(--dy-muted)' }}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
