import React, { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FolderSync,
  HardDrive,
  KeyRound,
  Laptop,
  Lock,
  Palette,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { getBrowserApi } from '@/lib/browser-api';
import { STYLES, THEMES } from '@/lib/themes';
import {
  exportBookmarksToNetscapeHtml,
  exportFullBackupToJson,
  exportSessionsToJson,
  importJsonPayload,
  importNativeBrowserBookmarks,
  importNetscapeBookmarksHtml,
  triggerFileDownload,
} from '@/lib/import-export';
import {
  linkDeviceWithPairingKey,
  syncNowBiDirectional,
  testActiveSyncProvider,
} from '@/lib/sync/manager';
import { createPairingKey, renderPairingQrDataUrl } from '@/lib/sync/pairing';
import { authorizeGoogleDriveOAuth } from '@/lib/sync/google-drive';
import {
  clearSessionPassphrase,
  getSessionPassphrase,
  hasSessionStorageSupport,
  setSessionPassphrase,
} from '@/lib/sync/session-key';
import type {
  DockyardSettings,
  SavedSession,
  StyleId,
  ThemeId,
} from '@/types/schema';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: DockyardSettings;
  sessions: SavedSession[];
  activeWorkspaceId: string;
  onPatchSettings: (patch: Partial<DockyardSettings>) => Promise<DockyardSettings>;
  onReload: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type SettingsTab = 'appearance' | 'sessions' | 'sync' | 'backup';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  sessions,
  activeWorkspaceId,
  onPatchSettings,
  onReload,
  onNotify,
}) => {
  const [tab, setTab] = useState<SettingsTab>('appearance');
  const [passphrase, setPassphrase] = useState('');
  const [keepUnlockedSession, setKeepUnlockedSession] = useState(true);
  const [sessionUnlocked, setSessionUnlocked] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);

  // Device Pairing states
  const [genPin, setGenPin] = useState('');
  const [generatedKey, setGeneratedKey] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [joinKey, setJoinKey] = useState('');
  const [joinPin, setJoinPin] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    getSessionPassphrase()
      .then((cached) => {
        setSessionUnlocked(Boolean(cached));
        if (cached && !passphrase) setPassphrase(cached);
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const updateSync = (patch: Partial<DockyardSettings['sync']>) => {
    onPatchSettings({
      sync: {
        ...settings.sync,
        ...patch,
      },
    });
  };

  const handleTestSync = async () => {
    setSyncBusy(true);
    setSyncStatus(null);
    try {
      const res = await testActiveSyncProvider();
      setSyncStatus(res.message);
    } catch (err) {
      setSyncStatus(err instanceof Error ? err.message : 'Sync test failed');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleLockSessionVault = async () => {
    await clearSessionPassphrase();
    setSessionUnlocked(false);
    setPassphrase('');
    getBrowserApi()?.runtime?.sendMessage?.({ type: 'DOCKYARD_RESCHEDULE_ALARM' }).catch?.(() => {});
    setSyncStatus('Vault locked — RAM session passphrase cleared.');
    onNotify('Encrypted vault locked');
  };

  const handleBiDirectionalSync = async () => {
    setSyncBusy(true);
    setSyncStatus(null);
    try {
      const res = await syncNowBiDirectional(passphrase);
      if (settings.sync.encryptPayload && passphrase.trim()) {
        if (keepUnlockedSession) {
          const ok = await setSessionPassphrase(passphrase);
          setSessionUnlocked(ok);
        } else {
          await clearSessionPassphrase();
          setSessionUnlocked(false);
        }
        getBrowserApi()?.runtime?.sendMessage?.({ type: 'DOCKYARD_RESCHEDULE_ALARM' }).catch?.(() => {});
      }
      await onReload();
      setSyncStatus(res.message);
      onNotify(res.message);
    } catch (err) {
      setSyncStatus(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleGoogleOAuth = async () => {
    setSyncBusy(true);
    setSyncStatus(null);
    try {
      const token = await authorizeGoogleDriveOAuth(settings.sync.googleDrive.clientId);
      await onPatchSettings({
        sync: {
          ...settings.sync,
          activeProvider: 'google-drive',
          googleDrive: {
            ...settings.sync.googleDrive,
            enabled: true,
            accessToken: token,
          },
        },
      });
      setSyncStatus('Connected to Google Drive AppData! Click "Sync Now" to run your first sync.');
      onNotify('Google Drive connected');
    } catch (err) {
      setSyncStatus(err instanceof Error ? err.message : 'Google OAuth failed');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleGeneratePairing = async () => {
    setSyncStatus(null);
    try {
      const key = await createPairingKey(settings, genPin, passphrase);
      const qr = await renderPairingQrDataUrl(key);
      setGeneratedKey(key);
      setQrDataUrl(qr);
      setSyncStatus('Generated encrypted DY1 Sync Key + QR Code! Paste it on your other device with the same PIN.');
    } catch (err) {
      setSyncStatus(err instanceof Error ? err.message : 'Could not generate pairing key');
    }
  };

  const handleLinkDevice = async () => {
    setSyncBusy(true);
    setSyncStatus(null);
    try {
      const res = await linkDeviceWithPairingKey(joinKey, joinPin);
      await onReload();
      setJoinKey('');
      setJoinPin('');
      setSyncStatus(res.message);
      onNotify(res.message);
    } catch (err) {
      setSyncStatus(err instanceof Error ? err.message : 'Failed to link device');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const isHtml = file.name.toLowerCase().endsWith('.html') || text.trim().startsWith('<!DOCTYPE NETSCAPE');
      const summary = isHtml
        ? await importNetscapeBookmarksHtml(text, activeWorkspaceId)
        : await importJsonPayload(text, { targetWorkspaceId: activeWorkspaceId, conflictStrategy: 'merge' });
      await onReload();
      onNotify(
        `Imported [${summary.detectedFormat}]: ${summary.collectionsImported} collections, ${summary.bookmarksImported} bookmarks, ${summary.sessionsImported} sessions`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Import failed');
    } finally {
      e.target.value = '';
    }
  };

  const handleImportBrowserBookmarks = async () => {
    try {
      const summary = await importNativeBrowserBookmarks(activeWorkspaceId);
      await onReload();
      onNotify(
        `Imported ${summary.bookmarksImported} browser bookmarks into ${summary.collectionsImported} collections`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Browser bookmarks import failed');
    }
  };

  const handleExportBackup = async () => {
    const json = await exportFullBackupToJson();
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`dockyard-backup-${stamp}.json`, json);
    onNotify('Downloaded full Dockyard backup JSON');
  };

  const handleExportHtml = async () => {
    const html = await exportBookmarksToNetscapeHtml();
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`dockyard-bookmarks-${stamp}.html`, html, 'text/html');
    onNotify('Exported Netscape Bookmarks HTML');
  };

  const handleExportSessions = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`dockyard-sessions-${stamp}.json`, exportSessionsToJson(sessions));
    onNotify(`Exported ${sessions.length} session(s)`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
        style={{ background: 'var(--dy-card-solid)', borderColor: 'var(--dy-border)' }}
      >
        {/* Top Bar */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--dy-border)', background: 'var(--dy-surface)' }}
        >
          <div>
            <h2 className="text-sm font-bold">Dockyard Settings · v0.2</h2>
            <p className="text-xs" style={{ color: 'var(--dy-muted)' }}>
              Themes, UI Styles, Auto-Save Sessions, Cross-Device Pairing & Zero-Server Sync
            </p>
          </div>
          <button type="button" onClick={onClose} className="dy-btn-secondary p-1.5 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Strip */}
        <div
          className="px-5 py-2.5 border-b flex flex-wrap items-center gap-1.5 text-xs"
          style={{ borderColor: 'var(--dy-border)' }}
        >
          {(
            [
              ['appearance', 'Themes & Styles', Palette],
              ['sessions', 'Session Engine', HardDrive],
              ['sync', 'Sync & Devices', Cloud],
              ['backup', 'Import / Export', FolderSync],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer font-medium transition"
              style={{
                background: tab === id ? 'var(--dy-accent)' : 'var(--dy-surface)',
                color: tab === id ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {tab === 'appearance' && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Color Theme Palette (5 Built-In)</span>
                  <div className="flex items-center gap-1">
                    {(['dark', 'light'] as const).map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => onPatchSettings({ colorScheme: sc })}
                        className="px-2.5 py-1 rounded-md capitalize cursor-pointer font-medium"
                        style={{
                          background: settings.colorScheme === sc ? 'var(--dy-accent)' : 'var(--dy-surface)',
                          color: settings.colorScheme === sc ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
                        }}
                      >
                        {sc}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {(Object.keys(THEMES) as ThemeId[]).map((tid) => {
                    const def = THEMES[tid];
                    const pal = settings.colorScheme === 'light' ? def.light : def.dark;
                    const active = settings.themeId === tid;
                    return (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => onPatchSettings({ themeId: tid })}
                        className="p-3 rounded-xl border text-left space-y-1.5 transition cursor-pointer"
                        style={{
                          background: pal.bg,
                          color: pal.text,
                          borderColor: active ? pal.accent : pal.border,
                          boxShadow: active ? `0 0 0 1px ${pal.accent}` : 'none',
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">
                            {def.code} · {def.name}
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="w-3 h-3 rounded-full" style={{ background: pal.accent }} />
                            <span className="w-3 h-3 rounded-full" style={{ background: pal.accent2 }} />
                          </span>
                        </div>
                        <p className="text-[11px] leading-snug" style={{ color: pal.muted }}>
                          {def.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--dy-border)' }}>
                <div className="font-semibold">UI Style Direction (4 Built-In)</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(Object.keys(STYLES) as StyleId[]).map((sid) => {
                    const st = STYLES[sid];
                    const active = settings.styleId === sid;
                    return (
                      <button
                        key={sid}
                        type="button"
                        onClick={() => onPatchSettings({ styleId: sid })}
                        className="p-3 rounded-xl border text-left space-y-1 transition cursor-pointer"
                        style={{
                          background: 'var(--dy-surface)',
                          borderColor: active ? 'var(--dy-accent)' : 'var(--dy-border)',
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">
                            {st.code} · {st.name}
                          </span>
                          {active && (
                            <span
                              className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                              style={{ background: 'var(--dy-accent)', color: 'var(--dy-accent-text)' }}
                            >
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                          {st.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--dy-border)' }}>
                <div className="font-semibold">Startpage Background & Widgets</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2 space-y-1">
                    <label style={{ color: 'var(--dy-muted)' }}>Custom Wallpaper Image URL (optional)</label>
                    <input
                      type="url"
                      value={settings.wallpaperUrl}
                      onChange={(e) => onPatchSettings({ wallpaperUrl: e.target.value })}
                      placeholder="https://images.unsplash.com/..."
                      className="dy-input w-full px-3 py-1.5"
                    />
                  </div>
                  <div className="space-y-1">
                    <label style={{ color: 'var(--dy-muted)' }}>
                      Wallpaper Opacity ({Math.round(settings.wallpaperOpacity * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0.05}
                      max={0.85}
                      step={0.05}
                      value={settings.wallpaperOpacity}
                      onChange={(e) => onPatchSettings({ wallpaperOpacity: Number(e.target.value) })}
                      className="w-full mt-2"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.showSearchBar}
                      onChange={(e) => onPatchSettings({ showSearchBar: e.target.checked })}
                    />
                    <span>Show Search Bar</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.showClockWidget}
                      onChange={(e) => onPatchSettings({ showClockWidget: e.target.checked })}
                    />
                    <span>Show Clock & Open Tabs</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.showRecentSessionCard}
                      onChange={(e) => onPatchSettings({ showRecentSessionCard: e.target.checked })}
                    />
                    <span>Show Latest Session Card</span>
                  </label>
                </div>
              </div>
            </>
          )}

          {tab === 'sessions' && (
            <div className="space-y-4">
              <div className="dy-surface p-4 space-y-3">
                <div className="font-semibold">Automatic Crash-Recovery Snapshots</div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoSaveEnabled}
                    onChange={(e) => onPatchSettings({ autoSaveEnabled: e.target.checked })}
                  />
                  <span>Enable scheduled auto-save snapshots (deduplicated & SHA-256 checksummed)</span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <label style={{ color: 'var(--dy-muted)' }}>Auto-Save Interval (minutes)</label>
                    <input
                      type="number"
                      min={5}
                      max={180}
                      value={settings.autoSaveIntervalMinutes}
                      onChange={(e) =>
                        onPatchSettings({ autoSaveIntervalMinutes: Math.max(5, Number(e.target.value) || 15) })
                      }
                      className="dy-input w-full px-3 py-1.5"
                    />
                  </div>
                  <div className="space-y-1">
                    <label style={{ color: 'var(--dy-muted)' }}>Max Auto-Save Snapshots Kept</label>
                    <input
                      type="number"
                      min={5}
                      max={200}
                      value={settings.autoSaveRetention}
                      onChange={(e) =>
                        onPatchSettings({ autoSaveRetention: Math.max(5, Number(e.target.value) || 40) })
                      }
                      className="dy-input w-full px-3 py-1.5"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoSaveOnWindowClose}
                    onChange={(e) => onPatchSettings({ autoSaveOnWindowClose: e.target.checked })}
                  />
                  <span>Auto-save snapshot when a browser window closes</span>
                </label>
              </div>

              <div className="dy-surface p-4 space-y-2.5">
                <div className="font-semibold">Restore & Tab Safety</div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.defaultLazyRestore}
                    onChange={(e) => onPatchSettings({ defaultLazyRestore: e.target.checked })}
                  />
                  <span>Default to Lazy / Discarded Restore (prevents RAM spikes when restoring 30+ tabs)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.excludePinnedOnClose}
                    onChange={(e) => onPatchSettings({ excludePinnedOnClose: e.target.checked })}
                  />
                  <span>Keep pinned tabs open when saving & closing a session</span>
                </label>
              </div>
            </div>
          )}

          {tab === 'sync' && (
            <div className="space-y-4">
              {/* Device Identity & Auto-Sync */}
              <div className="dy-surface p-4 space-y-3">
                <div className="flex items-center gap-2 font-semibold">
                  <Laptop className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent)' }} />
                  <span>This Device Identity</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label style={{ color: 'var(--dy-muted)' }}>Device Nickname (shown on other devices)</label>
                    <input
                      type="text"
                      value={settings.deviceName}
                      onChange={(e) => onPatchSettings({ deviceName: e.target.value })}
                      placeholder="e.g. M1 MacBook · Firefox"
                      className="dy-input w-full px-3 py-1.5"
                    />
                  </div>
                  <div className="space-y-1">
                    <label style={{ color: 'var(--dy-muted)' }}>Background Auto-Sync Interval (minutes)</label>
                    <input
                      type="number"
                      min={5}
                      max={120}
                      value={settings.sync.autoSyncIntervalMinutes}
                      onChange={(e) =>
                        updateSync({ autoSyncIntervalMinutes: Math.max(5, Number(e.target.value) || 10) })
                      }
                      className="dy-input w-full px-3 py-1.5"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.sync.autoSyncOnSave}
                      onChange={(e) => updateSync({ autoSyncOnSave: e.target.checked })}
                    />
                    <span>Automatic background 3-way sync</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.sync.shareLiveTabsAcrossDevices}
                      onChange={(e) => updateSync({ shareLiveTabsAcrossDevices: e.target.checked })}
                    />
                    <span>Share this device's live open tabs with my other browsers</span>
                  </label>
                </div>
              </div>

              {/* Provider Selector */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ['none', 'Local-Only'],
                    ['github-gist', 'GitHub Private Gist'],
                    ['webdav', 'WebDAV (Nextcloud / Self-Hosted)'],
                    ['google-drive', 'Google Drive (AppData)'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => updateSync({ activeProvider: id })}
                    className="px-3 py-2 rounded-lg border cursor-pointer font-medium transition"
                    style={{
                      background: settings.sync.activeProvider === id ? 'var(--dy-accent)' : 'var(--dy-surface)',
                      color: settings.sync.activeProvider === id ? 'var(--dy-accent-text)' : 'var(--dy-text)',
                      borderColor: 'var(--dy-border)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {settings.sync.activeProvider === 'github-gist' && (
                <div className="dy-surface p-4 space-y-3">
                  <div className="font-semibold">Private GitHub Gist Configuration</div>
                  <p className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                    Use a GitHub Personal Access Token with only the <code>gist</code> scope. Leave Gist ID empty on
                    first Sync and Dockyard will create a Private Gist automatically.
                  </p>
                  <div className="space-y-1">
                    <label style={{ color: 'var(--dy-muted)' }}>Personal Access Token (gist scope)</label>
                    <input
                      type="password"
                      value={settings.sync.githubGist.token}
                      onChange={(e) =>
                        updateSync({ githubGist: { ...settings.sync.githubGist, token: e.target.value } })
                      }
                      placeholder="ghp_... or github_pat_..."
                      className="dy-input w-full px-3 py-1.5 font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label style={{ color: 'var(--dy-muted)' }}>Private Gist ID (auto-filled after first Sync)</label>
                      <input
                        type="text"
                        value={settings.sync.githubGist.gistId}
                        onChange={(e) =>
                          updateSync({ githubGist: { ...settings.sync.githubGist, gistId: e.target.value } })
                        }
                        placeholder="Leave empty to create new"
                        className="dy-input w-full px-3 py-1.5 font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label style={{ color: 'var(--dy-muted)' }}>Gist Filename</label>
                      <input
                        type="text"
                        value={settings.sync.githubGist.filename}
                        onChange={(e) =>
                          updateSync({ githubGist: { ...settings.sync.githubGist, filename: e.target.value } })
                        }
                        className="dy-input w-full px-3 py-1.5 font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {settings.sync.activeProvider === 'webdav' && (
                <div className="dy-surface p-4 space-y-3">
                  <div className="font-semibold">WebDAV Server Configuration</div>
                  <p className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                    Works with Nextcloud, OwnCloud, Synology NAS, Koofr (free 10GB), or any standard WebDAV server.
                  </p>
                  <div className="space-y-1">
                    <label style={{ color: 'var(--dy-muted)' }}>WebDAV Base URL</label>
                    <input
                      type="url"
                      value={settings.sync.webdav.url}
                      onChange={(e) => updateSync({ webdav: { ...settings.sync.webdav, url: e.target.value } })}
                      placeholder="https://cloud.example.com/remote.php/dav/files/username"
                      className="dy-input w-full px-3 py-1.5 font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label style={{ color: 'var(--dy-muted)' }}>Username</label>
                      <input
                        type="text"
                        value={settings.sync.webdav.username}
                        onChange={(e) =>
                          updateSync({ webdav: { ...settings.sync.webdav, username: e.target.value } })
                        }
                        className="dy-input w-full px-3 py-1.5"
                      />
                    </div>
                    <div className="space-y-1">
                      <label style={{ color: 'var(--dy-muted)' }}>Password / App Password</label>
                      <input
                        type="password"
                        value={settings.sync.webdav.password}
                        onChange={(e) =>
                          updateSync({ webdav: { ...settings.sync.webdav, password: e.target.value } })
                        }
                        className="dy-input w-full px-3 py-1.5"
                      />
                    </div>
                    <div className="space-y-1">
                      <label style={{ color: 'var(--dy-muted)' }}>Remote File Path</label>
                      <input
                        type="text"
                        value={settings.sync.webdav.remotePath}
                        onChange={(e) =>
                          updateSync({ webdav: { ...settings.sync.webdav, remotePath: e.target.value } })
                        }
                        className="dy-input w-full px-3 py-1.5 font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {settings.sync.activeProvider === 'google-drive' && (
                <div className="dy-surface p-4 space-y-3">
                  <div className="font-semibold">Google Drive Hidden AppData Vault</div>
                  <p className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                    Stores your vault privately inside Google Drive's hidden <code>appDataFolder</code> (zero access to
                    your regular Drive files, zero server cost). Authorize via your Google OAuth Client ID or paste an
                    access token.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label style={{ color: 'var(--dy-muted)' }}>Google OAuth Client ID</label>
                      <input
                        type="text"
                        value={settings.sync.googleDrive.clientId}
                        onChange={(e) =>
                          updateSync({ googleDrive: { ...settings.sync.googleDrive, clientId: e.target.value } })
                        }
                        placeholder="xxxx.apps.googleusercontent.com"
                        className="dy-input w-full px-3 py-1.5 font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label style={{ color: 'var(--dy-muted)' }}>Vault Filename</label>
                      <input
                        type="text"
                        value={settings.sync.googleDrive.filename}
                        onChange={(e) =>
                          updateSync({ googleDrive: { ...settings.sync.googleDrive, filename: e.target.value } })
                        }
                        className="dy-input w-full px-3 py-1.5 font-mono"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={syncBusy}
                      onClick={handleGoogleOAuth}
                      className="dy-btn-primary px-3 py-1.5 cursor-pointer disabled:opacity-50"
                    >
                      Connect Google Drive (OAuth)
                    </button>
                    <input
                      type="password"
                      value={settings.sync.googleDrive.accessToken}
                      onChange={(e) =>
                        updateSync({ googleDrive: { ...settings.sync.googleDrive, accessToken: e.target.value } })
                      }
                      placeholder="Or paste OAuth access token..."
                      className="dy-input flex-1 min-w-[180px] px-3 py-1.5 font-mono"
                    />
                  </div>
                </div>
              )}

              {settings.sync.activeProvider !== 'none' && (
                <div className="dy-surface p-4 space-y-3">
                  <div className="flex items-center gap-2 font-semibold">
                    <Lock className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent-2)' }} />
                    <span>End-to-End Encryption (Optional AES-GCM-256) & Sync Actions</span>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.sync.encryptPayload}
                      onChange={(e) => updateSync({ encryptPayload: e.target.checked })}
                    />
                    <span>Encrypt bookmarks, sessions & live tabs locally before uploading</span>
                  </label>
                  <input
                    type="password"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder={
                      settings.sync.encryptPayload
                        ? 'Enter encryption passphrase (required for sync)'
                        : 'Optional passphrase (only needed if vault is encrypted)'
                    }
                    className="dy-input w-full px-3 py-1.5"
                  />
                  {settings.sync.encryptPayload && hasSessionStorageSupport() && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <label className="flex items-center gap-2 cursor-pointer" style={{ color: 'var(--dy-muted)' }}>
                        <input
                          type="checkbox"
                          checked={keepUnlockedSession}
                          onChange={(e) => setKeepUnlockedSession(e.target.checked)}
                        />
                        <span>Keep unlocked in RAM until browser closes (enables encrypted background auto-sync)</span>
                      </label>
                      {sessionUnlocked && (
                        <button
                          type="button"
                          onClick={handleLockSessionVault}
                          className="dy-btn-secondary px-2.5 py-1 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Unlock className="w-3 h-3" style={{ color: 'var(--dy-accent-2)' }} />
                          <span>Lock Vault Now</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={syncBusy}
                      onClick={handleTestSync}
                      className="dy-btn-secondary px-3 py-1.5 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Test Connection</span>
                    </button>
                    <button
                      type="button"
                      disabled={syncBusy}
                      onClick={handleBiDirectionalSync}
                      className="dy-btn-primary px-4 py-1.5 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
                      <span>Sync Now (3-Way Merge)</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 1-Click Cross-Device Pairing (DY1: Sync Key + QR Code) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Generate Pairing Key */}
                <div className="dy-surface p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <QrCode className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent)' }} />
                    <span>Connect Another Device</span>
                  </div>
                  <p className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                    Encrypt your sync config with a temporary PIN to generate a 1-click <code>DY1:</code> Sync Key &
                    QR code for your other browser/PC.
                  </p>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="password"
                      value={genPin}
                      onChange={(e) => setGenPin(e.target.value)}
                      placeholder="6-digit PIN..."
                      className="dy-input flex-1 px-2.5 py-1.5 font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleGeneratePairing}
                      className="dy-btn-primary px-3 py-1.5 cursor-pointer shrink-0"
                    >
                      Generate
                    </button>
                  </div>
                  {generatedKey && (
                    <div className="space-y-2 pt-1">
                      {qrDataUrl && (
                        <div className="flex justify-center p-2 rounded-lg bg-white">
                          <img src={qrDataUrl} alt="Dockyard Sync QR" className="w-36 h-36" />
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <input
                          readOnly
                          value={generatedKey}
                          className="dy-input flex-1 px-2 py-1 font-mono text-[10px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(generatedKey).catch(() => {});
                            onNotify('Copied DY1 Sync Key to clipboard');
                          }}
                          className="dy-btn-secondary p-1.5 cursor-pointer"
                          title="Copy DY1 Sync Key"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Join / Link Existing Device */}
                <div className="dy-surface p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <KeyRound className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent-2)' }} />
                    <span>Link Existing Device</span>
                  </div>
                  <p className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                    Paste a <code>DY1:...</code> Sync Key from Chrome, Firefox, Mac, or Windows + enter your PIN to
                    connect & merge instantly.
                  </p>
                  <textarea
                    rows={3}
                    value={joinKey}
                    onChange={(e) => setJoinKey(e.target.value)}
                    placeholder="DY1:eyJmb3JtYXQi..."
                    className="dy-input w-full px-2.5 py-1.5 font-mono text-[11px] resize-none"
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="password"
                      value={joinPin}
                      onChange={(e) => setJoinPin(e.target.value)}
                      placeholder="Enter 6-digit PIN"
                      className="dy-input flex-1 px-2.5 py-1.5 font-mono"
                    />
                    <button
                      type="button"
                      disabled={syncBusy || !joinKey.trim() || !joinPin.trim()}
                      onClick={handleLinkDevice}
                      className="dy-btn-primary px-3 py-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      Link & Sync
                    </button>
                  </div>
                </div>
              </div>

              {/* Companion Read-Only Web Viewer (PWA) */}
              <div className="dy-surface p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <Smartphone className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent)' }} />
                    <span>Mobile &amp; Companion Web Viewer (PWA)</span>
                  </div>
                  <p className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                    Open your synced bookmarks, sessions, and desktop live tabs read-only on Android, iOS, or any
                    browser using your <code>DY1:</code> Sync Key + PIN — 100% client-side decryption.
                  </p>
                </div>
                <a
                  href="https://ish4ra.github.io/dockyard/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dy-btn-secondary px-3 py-1.5 inline-flex items-center gap-1.5 shrink-0"
                >
                  <span>Open Web Viewer</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {syncStatus && (
                <div
                  className="p-2.5 rounded-lg border text-xs"
                  style={{ background: 'var(--dy-bg)', borderColor: 'var(--dy-accent)' }}
                >
                  {syncStatus}
                </div>
              )}
            </div>
          )}

          {tab === 'backup' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="dy-surface p-4 space-y-3">
                <div className="font-semibold">Export Everything</div>
                <p className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                  Your data is 100% portable with zero vendor lock-in. Export individual sessions, all sessions,
                  universal Bookmarks HTML, or a complete Dockyard backup.
                </p>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="w-full dy-btn-primary py-2 px-3 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Full Dockyard Backup (.json)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportSessions}
                    className="w-full dy-btn-secondary py-2 px-3 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export All Sessions Only ({sessions.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportHtml}
                    className="w-full dy-btn-secondary py-2 px-3 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Netscape Bookmarks (.html)</span>
                  </button>
                </div>
              </div>

              <div className="dy-surface p-4 space-y-3">
                <div className="font-semibold">Import & Migrate</div>
                <p className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                  Auto-detects <strong>Dockyard Session JSON</strong>, <strong>Dockyard Full Backup</strong>,{' '}
                  <strong>Toby JSON</strong>, <strong>Tab Session Manager JSON</strong>, and{' '}
                  <strong>Netscape Bookmarks HTML</strong>.
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.html,.htm,application/json,text/html"
                  onChange={handleImportFile}
                  className="hidden"
                />
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full dy-btn-primary py-2 px-3 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import JSON or Bookmarks HTML File</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleImportBrowserBookmarks}
                    className="w-full dy-btn-secondary py-2 px-3 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <FolderSync className="w-3.5 h-3.5" />
                    <span>Import Native Browser Bookmarks</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
