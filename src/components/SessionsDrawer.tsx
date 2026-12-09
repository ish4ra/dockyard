import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileCode2,
  FolderInput,
  Pin,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  exportSessionToMarkdown,
  exportSessionsToJson,
  importJsonPayload,
  triggerFileDownload,
} from '@/lib/import-export';
import { convertSessionToCollection, restoreSessionById } from '@/lib/sessions';
import { getFaviconUrl, getHostname } from '@/lib/browser-api';
import type { SavedSession, Workspace } from '@/types/schema';

interface SessionsDrawerProps {
  open: boolean;
  onClose: () => void;
  sessions: SavedSession[];
  workspaces: Workspace[];
  activeWorkspaceId: string;
  defaultLazy: boolean;
  onReload: () => Promise<void>;
  onDeleteSession: (id: string) => void;
  onRenameSession: (id: string, name: string) => void;
  onNotify: (msg: string) => void;
}

export const SessionsDrawer: React.FC<SessionsDrawerProps> = ({
  open,
  onClose,
  sessions,
  activeWorkspaceId,
  defaultLazy,
  onReload,
  onDeleteSession,
  onRenameSession,
  onNotify,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | 'manual' | 'auto' | 'imported'>('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedUrlsBySession, setSelectedUrlsBySession] = useState<Record<string, Set<string>>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const filtered = sessions.filter((s) => {
    if (filterKind === 'manual' && s.kind !== 'manual') return false;
    if (filterKind === 'auto' && s.kind !== 'auto-interval' && s.kind !== 'auto-window-close') return false;
    if (filterKind === 'imported' && s.kind !== 'imported') return false;
    if (query.trim()) {
      const q = query.toLowerCase();
      const inName = s.name.toLowerCase().includes(q);
      const inTabs = s.windows.some((w) =>
        w.tabs.some((t) => t.title.toLowerCase().includes(q) || t.url.toLowerCase().includes(q)),
      );
      return inName || inTabs;
    }
    return true;
  });

  const handleRestore = async (
    session: SavedSession,
    target: 'new-windows' | 'current-window',
    lazy: boolean,
  ) => {
    const selected = selectedUrlsBySession[session.id];
    const selectedUrls = selected && selected.size > 0 ? Array.from(selected) : undefined;
    const count = await restoreSessionById(session.id, { target, lazy, selectedUrls });
    onNotify(
      `Restored ${count} tab(s) from "${session.name}"${lazy ? ' (Lazy RAM-safe)' : ''}`,
    );
  };

  const handleExportSingle = (session: SavedSession) => {
    const safeName = session.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'session';
    triggerFileDownload(`${safeName}.dockyard-session.json`, exportSessionsToJson([session]));
    onNotify(`Exported "${session.name}" as JSON`);
  };

  const handleExportMarkdown = (session: SavedSession) => {
    const safeName = session.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'session';
    triggerFileDownload(`${safeName}.md`, exportSessionToMarkdown(session), 'text/markdown');
    onNotify(`Exported "${session.name}" as Markdown`);
  };

  const handleExportAll = () => {
    if (sessions.length === 0) return;
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`dockyard-sessions-${stamp}.json`, exportSessionsToJson(sessions));
    onNotify(`Exported all ${sessions.length} session(s)`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const summary = await importJsonPayload(text, {
        targetWorkspaceId: activeWorkspaceId,
        conflictStrategy: 'merge',
      });
      await onReload();
      onNotify(
        `Imported ${summary.sessionsImported} session(s) & ${summary.bookmarksImported} bookmark(s) [${summary.detectedFormat}]`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to import session file');
    } finally {
      e.target.value = '';
    }
  };

  const toggleTabSelect = (sessionId: string, url: string) => {
    setSelectedUrlsBySession((prev) => {
      const cur = new Set(prev[sessionId] ?? []);
      if (cur.has(url)) cur.delete(url);
      else cur.add(url);
      return { ...prev, [sessionId]: cur };
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-full flex flex-col border-l shadow-2xl"
        style={{ background: 'var(--dy-bg)', borderColor: 'var(--dy-border)' }}
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--dy-border)', background: 'var(--dy-surface)' }}
        >
          <div>
            <h2 className="text-sm font-bold">Session Vault & Recovery</h2>
            <p className="text-xs" style={{ color: 'var(--dy-muted)' }}>
              Export & re-import sessions across Chrome & Firefox · Checksummed IndexedDB
            </p>
          </div>
          <button type="button" onClick={onClose} className="dy-btn-secondary p-1.5 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls Bar */}
        <div
          className="px-5 py-3 border-b space-y-2.5"
          style={{ borderColor: 'var(--dy-border)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 text-xs">
              {(
                [
                  ['all', 'All'],
                  ['manual', 'Manual'],
                  ['auto', 'Auto-Save'],
                  ['imported', 'Imported'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilterKind(id)}
                  className="px-2.5 py-1 rounded-md cursor-pointer transition font-medium"
                  style={{
                    background: filterKind === id ? 'var(--dy-accent)' : 'var(--dy-surface)',
                    color: filterKind === id ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="dy-btn-secondary text-xs px-2.5 py-1.5 flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent)' }} />
                <span>Import Session JSON</span>
              </button>
              <button
                type="button"
                onClick={handleExportAll}
                disabled={sessions.length === 0}
                className="dy-btn-secondary text-xs px-2.5 py-1.5 flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent-2)' }} />
                <span>Export All</span>
              </button>
            </div>
          </div>

          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--dy-muted)' }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search sessions by name or URL inside tabs..."
              className="dy-input w-full text-xs pl-8 pr-3 py-2"
            />
          </div>
        </div>

        {/* Sessions List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {filtered.length === 0 ? (
            <div className="dy-card text-center py-12 space-y-2">
              <p className="text-sm font-medium">No matching sessions</p>
              <p className="text-xs" style={{ color: 'var(--dy-muted)' }}>
                Save your current tabs with <strong>Save Session</strong>, or import a{' '}
                <code>.dockyard-session.json</code> / Tab Session Manager JSON file.
              </p>
            </div>
          ) : (
            filtered.map((sess) => {
              const expanded = expandedId === sess.id;
              const selectedSet = selectedUrlsBySession[sess.id];
              const selectedCount = selectedSet?.size ?? 0;

              return (
                <div key={sess.id} className="dy-card space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : sess.id)}
                        className="mt-0.5 p-0.5 cursor-pointer"
                        style={{ color: 'var(--dy-muted)' }}
                      >
                        {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </button>

                      <div className="min-w-0 flex-1">
                        {editingId === sess.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              onRenameSession(sess.id, editName);
                              setEditingId(null);
                            }}
                            className="flex items-center gap-1.5"
                          >
                            <input
                              autoFocus
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="dy-input text-xs px-2 py-1 flex-1"
                            />
                            <button type="submit" className="dy-btn-primary text-xs px-2 py-1 cursor-pointer">
                              Save
                            </button>
                          </form>
                        ) : (
                          <div
                            className="text-xs font-semibold truncate cursor-pointer hover:underline"
                            onDoubleClick={() => {
                              setEditingId(sess.id);
                              setEditName(sess.name);
                            }}
                            title="Double-click to rename"
                          >
                            {sess.name}
                          </div>
                        )}
                        <div className="text-[11px] mt-0.5 font-mono" style={{ color: 'var(--dy-muted)' }}>
                          {new Date(sess.createdAt).toLocaleString()} · {sess.tabCount} tabs · {sess.windowCount}w
                        </div>
                      </div>
                    </div>

                    <span
                      className="text-[11px] font-mono px-2 py-0.5 rounded shrink-0"
                      style={{
                        background: 'var(--dy-surface)',
                        color: sess.kind === 'manual' ? 'var(--dy-accent)' : 'var(--dy-accent-2)',
                      }}
                    >
                      {sess.kind === 'manual'
                        ? 'Manual'
                        : sess.kind === 'imported'
                          ? 'Imported'
                          : 'Auto-Save'}
                    </span>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => handleRestore(sess, 'new-windows', defaultLazy)}
                      className="dy-btn-primary text-xs px-2.5 py-1 flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>
                        {selectedCount > 0
                          ? `Restore ${selectedCount} Selected`
                          : defaultLazy
                            ? 'Lazy Restore'
                            : 'Restore'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRestore(sess, 'current-window', defaultLazy)}
                      className="dy-btn-secondary text-xs px-2.5 py-1 flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Current Window</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportSingle(sess)}
                      className="dy-btn-secondary text-xs px-2.5 py-1 flex items-center gap-1 cursor-pointer"
                      title="Export this single session as portable JSON"
                    >
                      <Download className="w-3 h-3" />
                      <span>JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportMarkdown(sess)}
                      className="dy-btn-secondary text-xs px-2 py-1 flex items-center gap-1 cursor-pointer"
                      title="Export as Markdown"
                    >
                      <FileCode2 className="w-3 h-3" />
                      <span>MD</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const col = await convertSessionToCollection(sess.id, activeWorkspaceId);
                        if (col) {
                          await onReload();
                          onNotify(`Converted "${sess.name}" into Bookmark Collection`);
                        }
                      }}
                      className="dy-btn-secondary text-xs px-2 py-1 flex items-center gap-1 cursor-pointer"
                      title="Convert session into a permanent Bookmark Collection"
                    >
                      <FolderInput className="w-3 h-3" />
                      <span>→ Collection</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(sess.id)}
                      className="ml-auto p-1 text-rose-400 hover:opacity-100 opacity-75 cursor-pointer"
                      title="Delete session"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Expanded Tab Tree */}
                  {expanded && (
                    <div
                      className="pt-2.5 border-t space-y-2.5"
                      style={{ borderColor: 'var(--dy-border)' }}
                    >
                      {sess.windows.map((win, wIdx) => {
                        const groupMap = new Map(win.tabGroups.map((g) => [g.id, g]));
                        return (
                          <div key={wIdx} className="space-y-1">
                            <div
                              className="text-[11px] font-semibold font-mono"
                              style={{ color: 'var(--dy-muted)' }}
                            >
                              Window {wIdx + 1} ({win.tabs.length} tabs
                              {win.tabGroups.length > 0 ? ` · ${win.tabGroups.length} groups` : ''})
                            </div>
                            {win.tabs.map((tab, tIdx) => {
                              const grp = tab.groupId !== undefined ? groupMap.get(tab.groupId) : undefined;
                              const fav = getFaviconUrl(tab.url, tab.favIconUrl);
                              const isChecked = selectedSet?.has(tab.url) ?? false;
                              return (
                                <div
                                  key={`${wIdx}_${tIdx}`}
                                  className="flex items-center gap-2 px-2 py-1 rounded-md hover:bg-[var(--dy-surface)] text-xs"
                                >
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => toggleTabSelect(sess.id, tab.url)}
                                    className="cursor-pointer"
                                  />
                                  {fav && (
                                    <img
                                      src={fav}
                                      alt=""
                                      className="w-3.5 h-3.5 rounded-sm shrink-0"
                                      onError={(e) => {
                                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                                      }}
                                    />
                                  )}
                                  <a
                                    href={tab.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex-1 min-w-0 truncate hover:underline"
                                  >
                                    {tab.pinned && (
                                      <Pin
                                        className="w-2.5 h-2.5 inline mr-1"
                                        style={{ color: 'var(--dy-accent)' }}
                                      />
                                    )}
                                    {tab.title}
                                  </a>
                                  {grp && (
                                    <span
                                      className="text-[10px] px-1.5 py-0.2 rounded border shrink-0"
                                      style={{ borderColor: 'var(--dy-accent-2)', color: 'var(--dy-accent-2)' }}
                                    >
                                      {grp.title || 'Group'}
                                    </span>
                                  )}
                                  <span
                                    className="text-[11px] truncate max-w-[110px] hidden sm:inline"
                                    style={{ color: 'var(--dy-muted)' }}
                                  >
                                    {getHostname(tab.url)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
