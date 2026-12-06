import React, { useEffect, useMemo, useState } from 'react';
import { Archive, Bookmark, Globe, Laptop, Search } from 'lucide-react';
import { searchEverything } from '@/lib/search';
import { focusBrowserTab } from '@/lib/browser-api';
import type {
  BookmarkCollection,
  DeviceSnapshot,
  LiveOpenWindow,
  SavedSession,
  Workspace,
} from '@/types/schema';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  workspaces: Workspace[];
  collections: BookmarkCollection[];
  sessions: SavedSession[];
  openWindows: LiveOpenWindow[];
  remoteDevices: DeviceSnapshot[];
  onRestoreSession: (sessionId: string) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  workspaces,
  collections,
  sessions,
  openWindows,
  remoteDevices,
  onRestoreSession,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  const results = useMemo(
    () =>
      searchEverything({
        query,
        workspaces,
        collections,
        sessions,
        openWindows,
        remoteDevices,
        limit: 24,
      }),
    [query, workspaces, collections, sessions, openWindows, remoteDevices],
  );

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const activate = async (idx: number) => {
    const item = results[idx];
    if (!item) return;
    if (item.kind === 'open-tab' && item.tabId !== undefined) {
      await focusBrowserTab(item.tabId, item.windowId);
    } else if ((item.kind === 'bookmark' || item.kind === 'remote-tab') && item.url) {
      window.open(item.url, '_blank', 'noopener');
    } else if (item.kind === 'session' && item.sessionId) {
      onRestoreSession(item.sessionId);
    }
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(i + 1, Math.max(0, results.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      activate(selectedIndex);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden"
        style={{ background: 'var(--dy-card-solid)', borderColor: 'var(--dy-border)' }}
      >
        <div
          className="flex items-center gap-2.5 px-4 py-3 border-b"
          style={{ borderColor: 'var(--dy-border)' }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--dy-accent)' }} />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to open tab, open bookmark, or restore session..."
            className="flex-1 bg-transparent outline-none text-sm"
            style={{ color: 'var(--dy-text)' }}
          />
          <kbd
            className="text-[11px] font-mono px-1.5 py-0.5 rounded"
            style={{ background: 'var(--dy-surface)', color: 'var(--dy-muted)' }}
          >
            ESC
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto p-2 space-y-1">
          {results.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: 'var(--dy-muted)' }}>
              No matching open tabs, bookmarks, or sessions.
            </div>
          ) : (
            results.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => activate(idx)}
                  className="w-full px-3 py-2 rounded-lg flex items-center justify-between gap-3 text-left transition cursor-pointer"
                  style={{
                    background: active ? 'var(--dy-surface)' : 'transparent',
                    border: active ? '1px solid var(--dy-border)' : '1px solid transparent',
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.kind === 'open-tab' ? (
                      <Globe className="w-4 h-4 shrink-0" style={{ color: 'var(--dy-accent-2)' }} />
                    ) : item.kind === 'remote-tab' ? (
                      <Laptop className="w-4 h-4 shrink-0" style={{ color: 'var(--dy-accent)' }} />
                    ) : item.kind === 'session' ? (
                      <Archive className="w-4 h-4 shrink-0" style={{ color: 'var(--dy-accent)' }} />
                    ) : (
                      <Bookmark className="w-4 h-4 shrink-0" style={{ color: 'var(--dy-muted)' }} />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{item.title}</div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--dy-muted)' }}>
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  {item.badge && (
                    <span
                      className="text-[10px] font-mono px-2 py-0.5 rounded shrink-0"
                      style={{ background: 'var(--dy-bg)', color: 'var(--dy-muted)' }}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
