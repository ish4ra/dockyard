import React, { useEffect, useState } from 'react';
import { Anchor, X } from 'lucide-react';
import { captureAndSaveSession, formatDefaultSessionName } from '@/lib/sessions';

interface SaveSessionModalProps {
  open: boolean;
  onClose: () => void;
  selectedTabIds?: number[];
  defaultExcludePinned: boolean;
  onSaved: (msg: string) => void;
}

export const SaveSessionModal: React.FC<SaveSessionModalProps> = ({
  open,
  onClose,
  selectedTabIds,
  defaultExcludePinned,
  onSaved,
}) => {
  const hasSelected = Boolean(selectedTabIds && selectedTabIds.length > 0);
  const [name, setName] = useState(() => formatDefaultSessionName('manual'));
  const [scope, setScope] = useState<'current' | 'all' | 'selected'>(
    hasSelected ? 'selected' : 'current',
  );
  const [closeAfterSave, setCloseAfterSave] = useState(false);
  const [excludePinned, setExcludePinned] = useState(defaultExcludePinned);
  const [tagsStr, setTagsStr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(formatDefaultSessionName('manual'));
    setScope(selectedTabIds && selectedTabIds.length > 0 ? 'selected' : 'current');
    setCloseAfterSave(false);
    setExcludePinned(defaultExcludePinned);
    setTagsStr('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, selectedTabIds, defaultExcludePinned, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const tags = tagsStr
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const saved = await captureAndSaveSession({
        name: name.trim() || formatDefaultSessionName('manual'),
        scope,
        selectedTabIds,
        closeAfterSave,
        excludePinned,
        tags,
        kind: 'manual',
      });
      if (!saved) {
        onSaved('No restorable open tabs found to save.');
      } else {
        onSaved(
          `Saved "${saved.name}" (${saved.tabCount} tabs across ${saved.windowCount} window${saved.windowCount > 1 ? 's' : ''})`,
        );
      }
      onClose();
    } catch (err) {
      onSaved(err instanceof Error ? err.message : 'Failed to save session');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border p-5 space-y-4 shadow-2xl"
        style={{ background: 'var(--dy-card-solid)', borderColor: 'var(--dy-border)' }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Anchor className="w-4 h-4" style={{ color: 'var(--dy-accent)' }} />
            <h2 className="text-sm font-bold">Save Browser Session</h2>
          </div>
          <button type="button" onClick={onClose} className="dy-btn-secondary p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium" style={{ color: 'var(--dy-muted)' }}>
            Session Name
          </label>
          <input
            autoFocus
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Research Sprint, Dev Tabs..."
            className="dy-input w-full text-xs px-3 py-2"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium" style={{ color: 'var(--dy-muted)' }}>
            Capture Scope
          </label>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => setScope('current')}
              className="px-3 py-2 rounded-lg border cursor-pointer font-medium transition"
              style={{
                background: scope === 'current' ? 'var(--dy-accent)' : 'var(--dy-surface)',
                color: scope === 'current' ? 'var(--dy-accent-text)' : 'var(--dy-text)',
                borderColor: 'var(--dy-border)',
              }}
            >
              Current Window
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className="px-3 py-2 rounded-lg border cursor-pointer font-medium transition"
              style={{
                background: scope === 'all' ? 'var(--dy-accent)' : 'var(--dy-surface)',
                color: scope === 'all' ? 'var(--dy-accent-text)' : 'var(--dy-text)',
                borderColor: 'var(--dy-border)',
              }}
            >
              All Open Windows
            </button>
            {hasSelected && (
              <button
                type="button"
                onClick={() => setScope('selected')}
                className="col-span-2 px-3 py-2 rounded-lg border cursor-pointer font-medium transition"
                style={{
                  background: scope === 'selected' ? 'var(--dy-accent)' : 'var(--dy-surface)',
                  color: scope === 'selected' ? 'var(--dy-accent-text)' : 'var(--dy-text)',
                  borderColor: 'var(--dy-border)',
                }}
              >
                Selected Tabs Only ({selectedTabIds?.length})
              </button>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium" style={{ color: 'var(--dy-muted)' }}>
            Tags (comma-separated, optional)
          </label>
          <input
            type="text"
            value={tagsStr}
            onChange={(e) => setTagsStr(e.target.value)}
            placeholder="work, dev, research"
            className="dy-input w-full text-xs px-3 py-2"
          />
        </div>

        <div className="space-y-2 pt-1 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={closeAfterSave}
              onChange={(e) => setCloseAfterSave(e.target.checked)}
            />
            <span>Close captured tabs after saving (clean workspace)</span>
          </label>
          {closeAfterSave && (
            <label className="flex items-center gap-2 cursor-pointer pl-5" style={{ color: 'var(--dy-muted)' }}>
              <input
                type="checkbox"
                checked={excludePinned}
                onChange={(e) => setExcludePinned(e.target.checked)}
              />
              <span>Keep pinned tabs open</span>
            </label>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="dy-btn-secondary text-xs px-3.5 py-2 cursor-pointer">
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="dy-btn-primary text-xs px-4 py-2 cursor-pointer disabled:opacity-50"
          >
            {busy ? 'Saving...' : 'Save Session'}
          </button>
        </div>
      </form>
    </div>
  );
};
