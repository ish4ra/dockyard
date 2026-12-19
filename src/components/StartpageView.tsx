import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Clock,
  FolderDown,
  FolderPlus,
  Layers,
  Play,
  Plus,
  RotateCcw,
  Search,
  Square,
  StickyNote,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { SEARCH_ENGINES, STYLES } from '@/lib/themes';
import { createId } from '@/lib/db';
import { BookmarkCollectionCard } from '@/components/BookmarkCollectionCard';
import { DockyardSelect } from '@/components/ui/DockyardSelect';
import type {
  BookmarkCollection,
  DockyardSettings,
  SavedSession,
  UtilityWidget,
  WidgetType,
  Workspace,
} from '@/types/schema';

interface StartpageViewProps {
  workspace: Workspace;
  workspaces: Workspace[];
  collections: BookmarkCollection[];
  widgets: UtilityWidget[];
  latestSession?: SavedSession;
  totalOpenTabs: number;
  settings: DockyardSettings;
  onPatchSettings: (patch: Partial<DockyardSettings>) => void;
  onAddCollection: (params: { title: string; color?: string }) => void;
  onUpdateCollection: (colId: string, patch: Partial<BookmarkCollection>) => void;
  onDeleteCollection: (colId: string) => void;
  onDuplicateCollection: (colId: string) => void;
  onMoveCollectionToWorkspace: (colId: string, targetWorkspaceId: string) => void;
  onOpenImportTabs: (colId?: string) => void;
  onOpenImportBrowserBookmarks: () => void;
  onAddBookmark: (
    colId: string,
    input: { title: string; url: string; favicon?: string; note?: string; tags?: string[] },
  ) => void;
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
  onAddWidget: (type: WidgetType) => void;
  onUpdateWidget: (id: string, patch: Partial<UtilityWidget>) => void;
  onDeleteWidget: (id: string) => void;
  onRestoreSession: (sessionId: string) => void;
  onUpdateColumns: (wsId: string, cols: 2 | 3 | 4) => void;
  onNotify: (msg: string) => void;
}

const PomodoroCard: React.FC<{ widget: UtilityWidget; onDelete: () => void }> = ({
  widget,
  onDelete,
}) => {
  const initialSec = (widget.pomodoroMinutes || 25) * 60;
  const [seconds, setSeconds] = useState(initialSec);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      setSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [running]);

  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');

  return (
    <div className="dy-card flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: 'var(--dy-border)' }}>
        <div className="flex items-center gap-2">
          <Timer className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent)' }} />
          <span className="text-xs font-semibold">{widget.title}</span>
        </div>
        <button type="button" onClick={onDelete} className="opacity-60 hover:opacity-100 cursor-pointer">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="text-center py-2">
        <div className="text-3xl font-mono font-bold tracking-wider">
          {mins}:{secs}
        </div>
      </div>
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          className="dy-btn-primary text-xs px-3 py-1.5 flex items-center gap-1.5 cursor-pointer"
        >
          <Play className="w-3 h-3" />
          <span>{running ? 'Pause' : 'Start Focus'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            setSeconds(initialSec);
          }}
          className="dy-btn-secondary text-xs px-2.5 py-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

const NotesCard: React.FC<{
  widget: UtilityWidget;
  onSave: (content: string) => void;
  onDelete: () => void;
}> = ({ widget, onSave, onDelete }) => {
  const [draft, setDraft] = useState(widget.content || '');

  useEffect(() => {
    setDraft(widget.content || '');
  }, [widget.content]);

  return (
    <div className="dy-card space-y-2">
      <div
        className="flex items-center justify-between pb-2 border-b"
        style={{ borderColor: 'var(--dy-border)' }}
      >
        <div className="flex items-center gap-2">
          <StickyNote className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent-2)' }} />
          <span className="text-xs font-semibold">{widget.title}</span>
        </div>
        <button
          type="button"
          onClick={onDelete}
          className="opacity-60 hover:opacity-100 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft !== (widget.content || '')) {
            onSave(draft);
          }
        }}
        rows={5}
        placeholder="Write quick notes, commands, or checklists..."
        className="w-full bg-transparent text-xs outline-none resize-y leading-relaxed"
        style={{ color: 'var(--dy-text)' }}
      />
    </div>
  );
};

export const StartpageView: React.FC<StartpageViewProps> = ({
  workspace,
  workspaces,
  collections,
  widgets,
  latestSession,
  totalOpenTabs,
  settings,
  onPatchSettings,
  onAddCollection,
  onUpdateCollection,
  onDeleteCollection,
  onDuplicateCollection,
  onMoveCollectionToWorkspace,
  onOpenImportTabs,
  onOpenImportBrowserBookmarks,
  onAddBookmark,
  onUpdateBookmark,
  onRemoveBookmark,
  onMoveBookmark,
  onReorderCollection,
  onSortItems,
  onAddWidget,
  onUpdateWidget,
  onDeleteWidget,
  onRestoreSession,
  onUpdateColumns,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [pageFilter, setPageFilter] = useState('');
  const [nowTime, setNowTime] = useState(() => new Date());
  const [creatingCol, setCreatingCol] = useState(false);
  const [newColTitle, setNewColTitle] = useState('');
  const [taskDrafts, setTaskDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    const t = setInterval(() => setNowTime(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  const currentEngine =
    SEARCH_ENGINES.find((e) => e.id === settings.searchEngineId) ?? SEARCH_ENGINES[0];

  const searchEngineOptions = useMemo(
    () =>
      SEARCH_ENGINES.map((eng) => ({
        value: eng.id,
        label: eng.name,
        badge: eng.shortcut,
      })),
    [],
  );

  const visibleCollections = useMemo(() => {
    const q = pageFilter.trim().toLowerCase();
    if (!q) return collections;
    return collections
      .map((col) => {
        if (col.title.toLowerCase().includes(q)) return col;
        const matchedItems = col.items.filter(
          (bm) =>
            bm.title.toLowerCase().includes(q) ||
            bm.url.toLowerCase().includes(q) ||
            (bm.note && bm.note.toLowerCase().includes(q)) ||
            bm.tags.some((t) => t.toLowerCase().includes(q)),
        );
        return matchedItems.length > 0 ? { ...col, items: matchedItems, collapsed: false } : null;
      })
      .filter((c): c is BookmarkCollection => c !== null);
  }, [collections, pageFilter]);

  const handleWebSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    // Support !bang engine overrides (e.g. !gh react, !yt lofi)
    const bangMatch = /^(!\w+)\s+(.+)$/.exec(q);
    let targetEngine = currentEngine;
    let queryTerm = q;
    if (bangMatch) {
      const found = SEARCH_ENGINES.find((eng) => eng.shortcut === bangMatch[1].toLowerCase());
      if (found) {
        targetEngine = found;
        queryTerm = bangMatch[2];
      }
    }

    const url = targetEngine.urlTemplate.replace('%s', encodeURIComponent(queryTerm));
    window.location.href = url;
  };

  const handleCreateCollection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColTitle.trim()) return;
    onAddCollection({ title: newColTitle.trim() });
    setNewColTitle('');
    setCreatingCol(false);
  };

  const compactMeta = STYLES[settings.styleId]?.monoMeta;
  const gridColsClass =
    workspace.columns === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : workspace.columns === 4
        ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4'
        : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';

  return (
    <div className="max-w-[1440px] mx-auto px-4 py-5 space-y-5">
      {/* Top Hero Utility Bar: Search + Clock / Status */}
      {(settings.showSearchBar || settings.showClockWidget) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch" style={{ gap: 'var(--dy-gap)' }}>
          {settings.showSearchBar && (
            <form
              onSubmit={handleWebSearch}
              className={`${settings.showClockWidget ? 'lg:col-span-8' : 'lg:col-span-12'} dy-card flex flex-wrap items-center gap-2.5 relative z-20`}
            >
              <DockyardSelect
                value={currentEngine.id}
                options={searchEngineOptions}
                onChange={(val) => onPatchSettings({ searchEngineId: val })}
                className="w-40 shrink-0"
                accentLabel
              />
              <div className="flex-1 flex items-center gap-2 min-w-[180px]">
                <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--dy-muted)' }} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${currentEngine.name}... (try !gh, !yt, !mdn)`}
                  className="flex-1 bg-transparent outline-none text-sm"
                  style={{ color: 'var(--dy-text)' }}
                />
              </div>
              <button type="submit" className="dy-btn-primary text-xs px-3.5 py-1.5 cursor-pointer">
                Search
              </button>
            </form>
          )}

          {settings.showClockWidget && (
            <div
              className={`${settings.showSearchBar ? 'lg:col-span-4' : 'lg:col-span-12'} dy-card flex items-center justify-between gap-3`}
            >
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 shrink-0" style={{ color: 'var(--dy-accent-2)' }} />
                <div>
                  <div className={`text-lg font-bold leading-tight ${compactMeta ? 'font-mono' : ''}`}>
                    {nowTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--dy-muted)' }}>
                    {nowTime.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div
                  className="text-xs font-mono px-2 py-0.5 rounded-md inline-block"
                  style={{ background: 'var(--dy-surface)', color: 'var(--dy-accent)' }}
                >
                  {totalOpenTabs} open tabs
                </div>
                <div className="text-[11px] mt-1" style={{ color: 'var(--dy-muted)' }}>
                  Local-first · Private
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Workspace Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          {creatingCol ? (
            <form onSubmit={handleCreateCollection} className="flex items-center gap-1.5">
              <input
                autoFocus
                value={newColTitle}
                onChange={(e) => setNewColTitle(e.target.value)}
                placeholder="Block title..."
                className="dy-input text-xs px-2.5 py-1.5 w-44"
              />
              <button type="submit" className="dy-btn-primary text-xs px-3 py-1.5 cursor-pointer">
                Create
              </button>
              <button
                type="button"
                onClick={() => setCreatingCol(false)}
                className="dy-btn-secondary text-xs px-2.5 py-1.5 cursor-pointer"
              >
                Cancel
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setCreatingCol(true)}
              className="dy-btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent)' }} />
              <span>Add Bookmark Block</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenImportTabs()}
            className="dy-btn-secondary text-xs px-2.5 py-1.5 flex items-center gap-1.5 cursor-pointer"
            title="Pick specific open tabs and save them into a new or existing block"
          >
            <Layers className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent-2)' }} />
            <span>+ From Open Tabs</span>
          </button>

          <button
            type="button"
            onClick={onOpenImportBrowserBookmarks}
            className="dy-btn-secondary text-xs px-2.5 py-1.5 flex items-center gap-1.5 cursor-pointer"
            title="Import all browser bookmark folders & links into Dockyard"
          >
            <FolderDown className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent)' }} />
            <span>+ Browser Bookmarks</span>
          </button>

          <button
            type="button"
            onClick={() => onAddWidget('tasks')}
            className="dy-btn-secondary text-xs px-2.5 py-1.5 flex items-center gap-1.5 cursor-pointer"
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>+ Tasks</span>
          </button>
          <button
            type="button"
            onClick={() => onAddWidget('notes')}
            className="dy-btn-secondary text-xs px-2.5 py-1.5 flex items-center gap-1.5 cursor-pointer"
          >
            <StickyNote className="w-3.5 h-3.5" />
            <span>+ Note</span>
          </button>
          <button
            type="button"
            onClick={() => onAddWidget('pomodoro')}
            className="dy-btn-secondary text-xs px-2.5 py-1.5 flex items-center gap-1.5 cursor-pointer"
          >
            <Timer className="w-3.5 h-3.5" />
            <span>+ Pomodoro</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Instant Page Bookmark Filter */}
          <div className="relative">
            <Search
              className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--dy-muted)' }}
            />
            <input
              type="text"
              value={pageFilter}
              onChange={(e) => setPageFilter(e.target.value)}
              placeholder="Filter page..."
              className="dy-input text-xs pl-7 pr-6 py-1 w-36 focus:w-48 transition-all"
            />
            {pageFilter && (
              <button
                type="button"
                onClick={() => setPageFilter('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 opacity-65 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Column Density Selector */}
          <div
            className="flex items-center gap-1 p-0.5 rounded-lg border text-xs"
            style={{ background: 'var(--dy-surface)', borderColor: 'var(--dy-border)' }}
          >
            <span className="px-2 text-[11px]" style={{ color: 'var(--dy-muted)' }}>
              Columns
            </span>
            {([2, 3, 4] as const).map((cols) => (
              <button
                key={cols}
                type="button"
                onClick={() => onUpdateColumns(workspace.id, cols)}
                className="px-2 py-0.5 rounded-md font-mono cursor-pointer transition"
                style={{
                  background: workspace.columns === cols ? 'var(--dy-accent)' : 'transparent',
                  color: workspace.columns === cols ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
                }}
              >
                {cols}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Multi-Column Bookmark Collections Grid */}
      <div className={`grid ${gridColsClass} items-start`} style={{ gap: 'var(--dy-gap)' }}>
        {visibleCollections.map((col) => (
          <BookmarkCollectionCard
            key={col.id}
            collection={col}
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
            onNotify={onNotify}
          />
        ))}
      </div>

      {/* Utility Widgets & Recent Session Card Row */}
      {(widgets.length > 0 || (settings.showRecentSessionCard && latestSession)) && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 items-start" style={{ gap: 'var(--dy-gap)' }}>
          {widgets.map((wg) => {
            if (wg.type === 'pomodoro') {
              return (
                <PomodoroCard key={wg.id} widget={wg} onDelete={() => onDeleteWidget(wg.id)} />
              );
            }
            if (wg.type === 'tasks') {
              const tasks = wg.tasks ?? [];
              const draft = taskDrafts[wg.id] ?? '';
              return (
                <div key={wg.id} className="dy-card space-y-2.5">
                  <div
                    className="flex items-center justify-between pb-2 border-b"
                    style={{ borderColor: 'var(--dy-border)' }}
                  >
                    <div className="flex items-center gap-2">
                      <CheckSquare className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent)' }} />
                      <span className="text-xs font-semibold">{wg.title}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteWidget(wg.id)}
                      className="opacity-60 hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {tasks.map((t) => (
                      <div key={t.id} className="flex items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateWidget(wg.id, {
                              tasks: tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)),
                            })
                          }
                          className="flex items-center gap-2 text-left flex-1 cursor-pointer"
                        >
                          {t.done ? (
                            <CheckSquare className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--dy-accent-2)' }} />
                          ) : (
                            <Square className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--dy-muted)' }} />
                          )}
                          <span className={t.done ? 'line-through opacity-55' : ''}>{t.text}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateWidget(wg.id, { tasks: tasks.filter((x) => x.id !== t.id) })
                          }
                          className="opacity-40 hover:opacity-100 cursor-pointer text-[11px]"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!draft.trim()) return;
                      onUpdateWidget(wg.id, {
                        tasks: [...tasks, { id: createId('tsk'), text: draft.trim(), done: false }],
                      });
                      setTaskDrafts((prev) => ({ ...prev, [wg.id]: '' }));
                    }}
                    className="flex items-center gap-1.5 pt-1"
                  >
                    <input
                      value={draft}
                      onChange={(e) => setTaskDrafts((prev) => ({ ...prev, [wg.id]: e.target.value }))}
                      placeholder="Add a task..."
                      className="dy-input flex-1 text-xs px-2.5 py-1"
                    />
                    <button type="submit" className="dy-btn-secondary p-1.5 cursor-pointer">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              );
            }

            // Notes widget
            return (
              <NotesCard
                key={wg.id}
                widget={wg}
                onSave={(content) => onUpdateWidget(wg.id, { content })}
                onDelete={() => onDeleteWidget(wg.id)}
              />
            );
          })}

          {settings.showRecentSessionCard && latestSession && (
            <div className="dy-card space-y-2.5">
              <div
                className="flex items-center justify-between pb-2 border-b"
                style={{ borderColor: 'var(--dy-border)' }}
              >
                <span className="text-xs font-semibold">Latest Session Snapshot</span>
                <span
                  className="text-[11px] font-mono px-1.5 py-0.5 rounded"
                  style={{ background: 'var(--dy-surface)', color: 'var(--dy-accent-2)' }}
                >
                  {latestSession.kind === 'manual' ? 'Manual' : 'Auto-Save'}
                </span>
              </div>
              <div>
                <div className="text-xs font-semibold">{latestSession.name}</div>
                <div className="text-xs mt-0.5" style={{ color: 'var(--dy-muted)' }}>
                  {latestSession.tabCount} tabs · {latestSession.windowCount} window(s) ·{' '}
                  {new Date(latestSession.createdAt).toLocaleString()}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onRestoreSession(latestSession.id)}
                className="dy-btn-primary text-xs px-3 py-1.5 cursor-pointer"
              >
                Restore Session {settings.defaultLazyRestore ? '(Lazy)' : ''}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
