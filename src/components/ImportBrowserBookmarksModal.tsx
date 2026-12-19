import React, { useEffect, useState } from 'react';
import { BookmarkCheck, FolderDown, Layers, ShieldCheck, X } from 'lucide-react';
import { importNativeBrowserBookmarks } from '@/lib/import-export';
import { DockyardCheckbox } from '@/components/ui/DockyardCheckbox';

interface ImportBrowserBookmarksModalProps {
  open: boolean;
  onClose: () => void;
  activeWorkspaceId: string;
  activeWorkspaceName: string;
  onImported: (targetWorkspaceId: string, summaryMessage: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const ImportBrowserBookmarksModal: React.FC<ImportBrowserBookmarksModalProps> = ({
  open,
  onClose,
  activeWorkspaceId,
  activeWorkspaceName,
  onImported,
  onNotify,
}) => {
  const [mode, setMode] = useState<'new-page' | 'current-page'>('new-page');
  const [pageName, setPageName] = useState('Browser Bookmarks');
  const [dedupe, setDedupe] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const summary = await importNativeBrowserBookmarks(activeWorkspaceId, {
        mode,
        pageName: pageName.trim() || 'Browser Bookmarks',
        dedupe,
      });

      const skippedPart =
        summary.bookmarksSkipped && summary.bookmarksSkipped > 0
          ? ` (${summary.bookmarksSkipped} already saved)`
          : '';
      const msg =
        summary.bookmarksImported === 0 && summary.bookmarksSkipped
          ? `All ${summary.bookmarksSkipped} browser bookmarks are already saved in Dockyard`
          : `Saved ${summary.bookmarksImported} bookmark(s) across ${summary.collectionsImported} folder block(s)${skippedPart}`;

      await onImported(summary.targetWorkspaceId || activeWorkspaceId, msg);
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Browser bookmarks import failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
      onClick={() => !busy && onClose()}
    >
      <form
        onSubmit={handleImport}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden text-xs"
        style={{ background: 'var(--dy-card-solid)', borderColor: 'var(--dy-border)' }}
      >
        {/* Header */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--dy-border)', background: 'var(--dy-surface)' }}
        >
          <div className="flex items-center gap-2.5">
            <FolderDown className="w-4 h-4 shrink-0" style={{ color: 'var(--dy-accent)' }} />
            <div>
              <h2 className="text-sm font-bold">Import Browser Bookmarks</h2>
              <p className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                Save all browser bookmark folders, subfolders &amp; links into Dockyard in 1 click
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="dy-btn-secondary p-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--dy-muted)' }}>
              Destination Page
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('new-page')}
                className="p-3 rounded-xl border text-left transition cursor-pointer space-y-1"
                style={{
                  background:
                    mode === 'new-page'
                      ? 'color-mix(in srgb, var(--dy-accent) 12%, var(--dy-surface))'
                      : 'var(--dy-surface)',
                  borderColor: mode === 'new-page' ? 'var(--dy-accent)' : 'var(--dy-border)',
                }}
              >
                <div className="font-semibold flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent)' }} />
                  <span>Dedicated Page</span>
                </div>
                <div className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                  Keeps Home clean &amp; reuses the same page when re-syncing later.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMode('current-page')}
                className="p-3 rounded-xl border text-left transition cursor-pointer space-y-1"
                style={{
                  background:
                    mode === 'current-page'
                      ? 'color-mix(in srgb, var(--dy-accent) 12%, var(--dy-surface))'
                      : 'var(--dy-surface)',
                  borderColor: mode === 'current-page' ? 'var(--dy-accent)' : 'var(--dy-border)',
                }}
              >
                <div className="font-semibold truncate">
                  Current Page ({activeWorkspaceName})
                </div>
                <div className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                  Adds all browser bookmark folders directly onto this page.
                </div>
              </button>
            </div>

            {mode === 'new-page' && (
              <div className="pt-1">
                <input
                  type="text"
                  value={pageName}
                  onChange={(e) => setPageName(e.target.value)}
                  placeholder="Page name (e.g. Browser Bookmarks)..."
                  className="dy-input w-full px-3 py-1.5 text-xs"
                />
              </div>
            )}
          </div>

          <div className="dy-surface p-3 space-y-2.5">
            <DockyardCheckbox
              checked={dedupe}
              onChange={setDedupe}
              label="Skip already imported URLs (Deduplicate on re-import)"
            />
            <div className="flex items-start gap-2 text-[11px]" style={{ color: 'var(--dy-muted)' }}>
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--dy-accent-2)' }} />
              <span>
                Preserves nested folders (e.g. <code className="font-mono">Work / Design</code>). Your browser
                will prompt once for read-only <code className="font-mono">bookmarks</code> permission — everything
                stays 100% local in IndexedDB.
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="dy-btn-secondary px-3.5 py-2 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="dy-btn-primary px-4 py-2 flex items-center gap-1.5 cursor-pointer disabled:opacity-55"
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              <span>{busy ? 'Importing...' : 'Import All Folders & Bookmarks'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
