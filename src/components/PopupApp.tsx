import React, { useEffect, useState } from 'react';
import { Anchor, BookmarkPlus, Download, ExternalLink, RotateCcw } from 'lucide-react';
import { useDockyardStore } from '@/store/useDockyardStore';
import {
  getBrowserApi,
  isRestorableUrl,
  openDockyardDashboardTab,
} from '@/lib/browser-api';
import {
  captureAndSaveSession,
  formatDefaultSessionName,
  restoreSessionById,
} from '@/lib/sessions';
import { exportSessionsToJson, triggerFileDownload } from '@/lib/import-export';

export const PopupApp: React.FC = () => {
  const store = useDockyardStore();
  const [activeTab, setActiveTab] = useState<{ title: string; url: string; favIconUrl?: string } | null>(null);
  const [targetColId, setTargetColId] = useState('');
  const [sessionName, setSessionName] = useState(() => formatDefaultSessionName('manual'));
  const [closeAfter, setCloseAfter] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    const api = getBrowserApi();
    api?.tabs?.query?.({ active: true, currentWindow: true }).then((tabs) => {
      const t = tabs[0];
      if (t?.url && isRestorableUrl(t.url)) {
        setActiveTab({ title: t.title || t.url, url: t.url, favIconUrl: t.favIconUrl });
      }
    });
  }, []);

  useEffect(() => {
    if (!targetColId && store.collections.length > 0) {
      setTargetColId(store.collections[0].id);
    }
  }, [store.collections, targetColId]);

  const handleSaveCurrentTab = async () => {
    if (!activeTab || !targetColId) return;
    await store.addBookmarkToCollection(targetColId, {
      title: activeTab.title,
      url: activeTab.url,
      favicon: activeTab.favIconUrl,
    });
    setStatus('Saved current tab to collection!');
  };

  const handleQuickSaveSession = async (scope: 'current' | 'all') => {
    const saved = await captureAndSaveSession({
      name: sessionName.trim() || formatDefaultSessionName('manual'),
      scope,
      closeAfterSave: closeAfter,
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

  return (
    <div className="w-[360px] dy-app-bg p-3.5 space-y-3 text-xs">
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 border-b" style={{ borderColor: 'var(--dy-border)' }}>
        <div className="flex items-center gap-2">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center"
            style={{
              background: 'linear-gradient(135deg, var(--dy-accent), var(--dy-accent-2))',
              color: 'var(--dy-accent-text)',
            }}
          >
            <Anchor className="w-4 h-4 stroke-[2.4]" />
          </div>
          <div>
            <div className="font-bold text-sm leading-tight">Dockyard</div>
            <div className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
              {store.totalOpenTabs} open tabs · {store.sessions.length} sessions
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => openDockyardDashboardTab()}
          className="dy-btn-secondary px-2.5 py-1.5 flex items-center gap-1 cursor-pointer"
        >
          <span>Dashboard</span>
          <ExternalLink className="w-3 h-3" />
        </button>
      </div>

      {status && (
        <div
          className="px-3 py-2 rounded-lg border text-xs"
          style={{ background: 'var(--dy-surface)', borderColor: 'var(--dy-accent)' }}
        >
          {status}
        </div>
      )}

      {/* Save Current Tab */}
      {activeTab && store.collections.length > 0 && (
        <div className="dy-card space-y-2 !p-3">
          <div className="font-semibold flex items-center gap-1.5">
            <BookmarkPlus className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent)' }} />
            <span>Bookmark Current Tab</span>
          </div>
          <div className="truncate text-[11px]" style={{ color: 'var(--dy-muted)' }}>
            {activeTab.title}
          </div>
          <div className="flex items-center gap-1.5">
            <select
              value={targetColId}
              onChange={(e) => setTargetColId(e.target.value)}
              className="dy-input flex-1 px-2 py-1.5 text-xs"
            >
              {store.collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleSaveCurrentTab}
              className="dy-btn-primary px-3 py-1.5 cursor-pointer shrink-0"
            >
              Save
            </button>
          </div>
        </div>
      )}

      {/* Quick Save Session */}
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
        <label className="flex items-center gap-2 cursor-pointer text-[11px]" style={{ color: 'var(--dy-muted)' }}>
          <input type="checkbox" checked={closeAfter} onChange={(e) => setCloseAfter(e.target.checked)} />
          <span>Close tabs after saving (keeps pinned)</span>
        </label>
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

      {/* Recent Sessions */}
      {store.sessions.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider px-0.5" style={{ color: 'var(--dy-muted)' }}>
            Recent Sessions
          </div>
          {store.sessions.slice(0, 3).map((s) => (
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
  );
};
