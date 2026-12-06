import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  Copy,
  ExternalLink,
  FileJson,
  FolderOpen,
  Globe,
  KeyRound,
  Laptop,
  Layers,
  Lock,
  Moon,
  Palette,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react';
import { applyAppearanceToDocument, STYLES, THEMES } from '@/lib/themes';
import type { PairingBundle } from '@/lib/sync/pairing';
import type { ColorScheme, SavedSession, StyleId, ThemeId } from '@/types/schema';
import {
  createDemoVault,
  loadVaultFromManualConfig,
  loadVaultFromPairingKey,
  parseVaultText,
  pullVaultFromBundle,
  type CompanionVaultData,
} from './vault-loader';

const REMEMBERED_KEY_STORAGE = 'dockyard_companion_encrypted_dy1';

type UnlockTab = 'pairing' | 'file' | 'manual';
type ViewTab = 'bookmarks' | 'sessions' | 'devices';
type ManualProvider = 'github-gist' | 'webdav' | 'google-drive';

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function CompanionApp() {
  const [themeId, setThemeId] = useState<ThemeId>('harbor');
  const [styleId, setStyleId] = useState<StyleId>('glass');
  const [colorScheme, setColorScheme] = useState<ColorScheme>('dark');
  const [showAppearance, setShowAppearance] = useState(false);

  // Unlock state
  const [unlockTab, setUnlockTab] = useState<UnlockTab>('pairing');
  const [pairingKey, setPairingKey] = useState(() => {
    try {
      return localStorage.getItem(REMEMBERED_KEY_STORAGE) || '';
    } catch {
      return '';
    }
  });
  const [pairingPin, setPairingPin] = useState('');
  const [rememberEncryptedKey, setRememberEncryptedKey] = useState(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBERED_KEY_STORAGE));
    } catch {
      return false;
    }
  });
  const [overridePassphrase, setOverridePassphrase] = useState('');

  // File unlock state
  const [filePassphrase, setFilePassphrase] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Manual provider state
  const [manualProvider, setManualProvider] = useState<ManualProvider>('github-gist');
  const [gistToken, setGistToken] = useState('');
  const [gistId, setGistId] = useState('');
  const [gistFilename, setGistFilename] = useState('dockyard-sync.json');
  const [webdavUrl, setWebdavUrl] = useState('');
  const [webdavUser, setWebdavUser] = useState('');
  const [webdavPass, setWebdavPass] = useState('');
  const [webdavPath, setWebdavPath] = useState('/dockyard/dockyard-sync.json');
  const [gdriveToken, setGdriveToken] = useState('');
  const [gdriveFileId, setGdriveFileId] = useState('');
  const [gdriveFilename, setGdriveFilename] = useState('dockyard-sync.json');
  const [manualPassphrase, setManualPassphrase] = useState('');

  // Active unlocked vault state
  const [vault, setVault] = useState<CompanionVaultData | null>(null);
  const [activeBundle, setActiveBundle] = useState<PairingBundle | null>(null);
  const [activePassphrase, setActivePassphrase] = useState('');
  const [sourceLabel, setSourceLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Browser workspace UI state
  const [viewTab, setViewTab] = useState<ViewTab>('bookmarks');
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedSessions, setExpandedSessions] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    applyAppearanceToDocument(themeId, styleId, colorScheme);
  }, [themeId, styleId, colorScheme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!vault) return;
      if ((e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) &&
          document.activeElement?.tagName !== 'INPUT' &&
          document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [vault]);

  const applyVault = (
    nextVault: CompanionVaultData,
    label: string,
    bundle: PairingBundle | null,
    passphrase = '',
  ) => {
    setVault(nextVault);
    setSourceLabel(label);
    setActiveBundle(bundle);
    setActivePassphrase(passphrase);
    setThemeId(nextVault.appearance.themeId);
    setStyleId(nextVault.appearance.styleId);
    setColorScheme(nextVault.appearance.colorScheme);
    setSelectedWorkspaceId('all');
    setSearchQuery('');
    setError(null);
    if (nextVault.collections.length === 0 && nextVault.sessions.length > 0) {
      setViewTab('sessions');
    } else {
      setViewTab('bookmarks');
    }
    if (nextVault.sessions[0]) {
      setExpandedSessions({ [nextVault.sessions[0].id]: true });
    }
  };

  const handleUnlockPairing = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { vault: loaded, bundle, providerLabel } = await loadVaultFromPairingKey(
        pairingKey,
        pairingPin,
        overridePassphrase,
      );
      try {
        if (rememberEncryptedKey) {
          localStorage.setItem(REMEMBERED_KEY_STORAGE, pairingKey.trim());
        } else {
          localStorage.removeItem(REMEMBERED_KEY_STORAGE);
        }
      } catch {
        // Ignore storage quota / privacy mode errors
      }
      setPairingPin('');
      applyVault(loaded, providerLabel, bundle, overridePassphrase);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unlock Sync Key.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileLoad = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const text = await file.text();
      const loaded = await parseVaultText(text, filePassphrase);
      applyVault(loaded, `Offline · ${file.name}`, null, filePassphrase);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read Dockyard backup file.');
    } finally {
      setBusy(false);
    }
  };

  const handleManualConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { vault: loaded, bundle, providerLabel } = await loadVaultFromManualConfig({
        provider: manualProvider,
        passphrase: manualPassphrase,
        ...(manualProvider === 'github-gist'
          ? { githubGist: { token: gistToken, gistId, filename: gistFilename } }
          : {}),
        ...(manualProvider === 'webdav'
          ? { webdav: { url: webdavUrl, username: webdavUser, password: webdavPass, remotePath: webdavPath } }
          : {}),
        ...(manualProvider === 'google-drive'
          ? { googleDrive: { accessToken: gdriveToken, fileId: gdriveFileId, filename: gdriveFilename } }
          : {}),
      });
      applyVault(loaded, providerLabel, bundle, manualPassphrase);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch remote vault.');
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshVault = async () => {
    if (!activeBundle) return;
    setBusy(true);
    setError(null);
    try {
      const { vault: refreshed, providerLabel } = await pullVaultFromBundle(
        activeBundle,
        activePassphrase,
      );
      setVault(refreshed);
      setSourceLabel(providerLabel);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refresh failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleLockAndWipe = () => {
    setVault(null);
    setActiveBundle(null);
    setActivePassphrase('');
    setSourceLabel('');
    setPairingPin('');
    setOverridePassphrase('');
    setManualPassphrase('');
    setError(null);
  };

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      // Clipboard unavailable in insecure contexts
    }
  };

  const query = searchQuery.trim().toLowerCase();

  const filteredCollections = useMemo(() => {
    if (!vault) return [];
    return vault.collections
      .filter((col) => selectedWorkspaceId === 'all' || col.workspaceId === selectedWorkspaceId)
      .map((col) => {
        if (!query) return col;
        const titleMatches = col.title.toLowerCase().includes(query);
        const matchingItems = col.items.filter(
          (item) =>
            titleMatches ||
            item.title.toLowerCase().includes(query) ||
            item.url.toLowerCase().includes(query) ||
            (item.note || '').toLowerCase().includes(query) ||
            item.tags.some((t) => t.toLowerCase().includes(query)),
        );
        return { ...col, items: matchingItems };
      })
      .filter((col) => !query || col.items.length > 0);
  }, [vault, selectedWorkspaceId, query]);

  const filteredSessions = useMemo(() => {
    if (!vault) return [];
    if (!query) return vault.sessions;
    return vault.sessions.filter((s) => {
      if (
        s.name.toLowerCase().includes(query) ||
        s.tags.some((t) => t.toLowerCase().includes(query)) ||
        (s.originDeviceName || '').toLowerCase().includes(query)
      ) {
        return true;
      }
      return s.windows.some((w) =>
        w.tabs.some(
          (t) => t.title.toLowerCase().includes(query) || t.url.toLowerCase().includes(query),
        ),
      );
    });
  }, [vault, query]);

  const filteredDevices = useMemo(() => {
    if (!vault) return [];
    if (!query) return vault.devices;
    return vault.devices
      .map((dev) => {
        const devMatch = dev.deviceName.toLowerCase().includes(query);
        const nextWindows = dev.windows
          .map((w) => ({
            ...w,
            tabs: devMatch
              ? w.tabs
              : w.tabs.filter(
                  (t) => t.title.toLowerCase().includes(query) || t.url.toLowerCase().includes(query),
                ),
          }))
          .filter((w) => w.tabs.length > 0);
        return { ...dev, windows: nextWindows };
      })
      .filter((dev) => dev.windows.length > 0);
  }, [vault, query]);

  const totalBookmarks = useMemo(
    () => (vault ? vault.collections.reduce((sum, c) => sum + c.items.length, 0) : 0),
    [vault],
  );

  const totalLiveDeviceTabs = useMemo(
    () => (vault ? vault.devices.reduce((sum, d) => sum + d.tabCount, 0) : 0),
    [vault],
  );

  const renderSessionCard = (session: SavedSession) => {
    const isExpanded = Boolean(expandedSessions[session.id]);
    const allUrls = session.windows.flatMap((w) => w.tabs.map((t) => t.url)).join('\n');

    return (
      <article key={session.id} className="dy-card flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <button
            type="button"
            onClick={() =>
              setExpandedSessions((prev) => ({ ...prev, [session.id]: !prev[session.id] }))
            }
            className="flex flex-1 items-start gap-2.5 text-left"
          >
            <span className="mt-0.5 text-[var(--dy-accent)]">
              {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-sm font-semibold text-[var(--dy-text)]">
                  {session.name}
                </h3>
                <span className="rounded-md border border-[var(--dy-border)] bg-[var(--dy-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--dy-muted)]">
                  {session.tabCount} tabs · {session.windowCount} win
                </span>
                {session.originDeviceName && (
                  <span className="rounded-md border border-[var(--dy-border)] bg-[var(--dy-surface)] px-1.5 py-0.5 text-[10px] text-[var(--dy-accent-2)]">
                    {session.originDeviceName}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[var(--dy-muted)]">
                {session.kind === 'manual' ? 'Manual snapshot' : 'Auto-saved snapshot'} ·{' '}
                {formatRelativeTime(session.createdAt)}
                {session.notes ? ` · ${session.notes}` : ''}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => copyText(`sess_${session.id}`, allUrls)}
            className="dy-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs"
            title="Copy all URLs in this session"
          >
            {copiedId === `sess_${session.id}` ? (
              <>
                <Check className="h-3.5 w-3.5 text-[var(--dy-accent-2)]" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy URLs
              </>
            )}
          </button>
        </div>

        {isExpanded && (
          <div className="flex flex-col gap-2 border-t border-[var(--dy-border)] pt-3">
            {session.windows.map((win, wIdx) => {
              const groupMap = new Map(win.tabGroups.map((g) => [g.id, g]));
              return (
                <div key={wIdx} className="flex flex-col gap-1.5">
                  {session.windows.length > 1 && (
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--dy-muted)]">
                      Window {wIdx + 1}
                    </div>
                  )}
                  {win.tabs.map((tab, tIdx) => {
                    const grp = tab.groupId !== undefined ? groupMap.get(tab.groupId) : undefined;
                    return (
                      <a
                        key={`${wIdx}_${tIdx}_${tab.url}`}
                        href={tab.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="dy-surface flex items-center justify-between gap-2 px-3 py-2 text-xs transition hover:border-[var(--dy-accent)]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            {tab.pinned && (
                              <span className="rounded bg-[var(--dy-accent)]/20 px-1 py-0.5 font-mono text-[9px] font-bold text-[var(--dy-accent)]">
                                PIN
                              </span>
                            )}
                            {grp && (
                              <span className="rounded bg-[var(--dy-accent-2)]/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[var(--dy-accent-2)]">
                                {grp.title || 'Group'}
                              </span>
                            )}
                            <span className="truncate font-medium text-[var(--dy-text)]">
                              {tab.title || tab.url}
                            </span>
                          </div>
                          <div className="truncate text-[11px] text-[var(--dy-muted)]">
                            {safeHostname(tab.url)}
                          </div>
                        </div>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--dy-muted)]" />
                      </a>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="min-h-screen text-[var(--dy-text)]">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--dy-border)] bg-[var(--dy-bg)]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <img
              src="./icon/icon-128.png"
              alt="Dockyard"
              className="h-8 w-8 rounded-lg shadow-sm"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight">Dockyard Companion</span>
                <span className="rounded-md border border-[var(--dy-border)] bg-[var(--dy-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--dy-accent)]">
                  READ-ONLY PWA
                </span>
              </div>
              {sourceLabel ? (
                <p className="text-[11px] text-[var(--dy-muted)]">
                  {sourceLabel}
                  {vault?.wasEncrypted ? ' · AES-GCM-256' : ''}
                  {vault ? ` · Updated ${formatRelativeTime(vault.exportedAt)}` : ''}
                </p>
              ) : (
                <p className="text-[11px] text-[var(--dy-muted)]">
                  Zero-server client-side vault viewer
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {vault && activeBundle && (
              <button
                type="button"
                onClick={handleRefreshVault}
                disabled={busy}
                className="dy-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs"
                title="Pull latest snapshot from vault"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setColorScheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className="dy-btn-secondary p-1.5"
              title="Toggle Dark / Light scheme"
              aria-label="Toggle Dark or Light mode"
            >
              {colorScheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setShowAppearance((prev) => !prev)}
              className="dy-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs"
              title="Preview 5 themes and 4 UI styles"
            >
              <Palette className="h-3.5 w-3.5 text-[var(--dy-accent)]" />
              <span className="hidden sm:inline">{THEMES[themeId].code}</span>
            </button>

            {vault && (
              <button
                type="button"
                onClick={handleLockAndWipe}
                className="dy-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-[var(--dy-accent-2)]"
                title="Lock viewer and clear in-memory credentials"
              >
                <Lock className="h-3.5 w-3.5" />
                Lock
              </button>
            )}
          </div>
        </div>

        {/* Inline Theme & Style Drawer */}
        {showAppearance && (
          <div className="border-t border-[var(--dy-border)] bg-[var(--dy-surface)]/95">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase text-[var(--dy-muted)]">
                  Theme:
                </span>
                {(Object.keys(THEMES) as ThemeId[]).map((id) => {
                  const t = THEMES[id];
                  const active = themeId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setThemeId(id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
                        active
                          ? 'border-[var(--dy-accent)] bg-[var(--dy-accent)]/15 font-semibold text-[var(--dy-accent)]'
                          : 'border-[var(--dy-border)] bg-[var(--dy-bg)] text-[var(--dy-muted)] hover:text-[var(--dy-text)]'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: t.dark.accent }}
                      />
                      {t.code} {t.name}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10px] font-semibold uppercase text-[var(--dy-muted)]">
                  Style:
                </span>
                {(Object.keys(STYLES) as StyleId[]).map((id) => {
                  const st = STYLES[id];
                  const active = styleId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setStyleId(id)}
                      className={`rounded-lg border px-2 py-1 text-xs transition ${
                        active
                          ? 'border-[var(--dy-accent-2)] bg-[var(--dy-accent-2)]/15 font-semibold text-[var(--dy-accent-2)]'
                          : 'border-[var(--dy-border)] bg-[var(--dy-bg)] text-[var(--dy-muted)] hover:text-[var(--dy-text)]'
                      }`}
                    >
                      {st.code} {st.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-6">
        {!vault ? (
          <div className="mx-auto max-w-xl">
            <div className="mb-6 text-center">
              <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--dy-border)] bg-[var(--dy-surface)] px-3 py-1 text-xs text-[var(--dy-accent-2)]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Client-side Web Crypto decryption · Zero backend servers
              </div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Access Your Dockyard Anywhere
              </h1>
              <p className="mt-2 text-sm text-[var(--dy-muted)]">
                Unlock your synced bookmarks, saved sessions, and desktop open tabs using a{' '}
                <code className="rounded bg-[var(--dy-surface)] px-1.5 py-0.5 font-mono text-xs text-[var(--dy-accent)]">
                  DY1:
                </code>{' '}
                Sync Key, an offline backup file, or explore the live demo.
              </p>
            </div>

            <div className="dy-card flex flex-col gap-5">
              {/* Unlock Mode Tabs */}
              <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--dy-border)] bg-[var(--dy-bg)] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setUnlockTab('pairing');
                    setError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition ${
                    unlockTab === 'pairing'
                      ? 'bg-[var(--dy-accent)] text-[var(--dy-accent-text)]'
                      : 'text-[var(--dy-muted)] hover:text-[var(--dy-text)]'
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  DY1: Key
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUnlockTab('file');
                    setError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition ${
                    unlockTab === 'file'
                      ? 'bg-[var(--dy-accent)] text-[var(--dy-accent-text)]'
                      : 'text-[var(--dy-muted)] hover:text-[var(--dy-text)]'
                  }`}
                >
                  <FileJson className="h-3.5 w-3.5" />
                  Backup File
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUnlockTab('manual');
                    setError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition ${
                    unlockTab === 'manual'
                      ? 'bg-[var(--dy-accent)] text-[var(--dy-accent-text)]'
                      : 'text-[var(--dy-muted)] hover:text-[var(--dy-text)]'
                  }`}
                >
                  <Cloud className="h-3.5 w-3.5" />
                  Manual Sync
                </button>
              </div>

              {error && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-xs text-red-300">
                  {error}
                </div>
              )}

              {/* Tab 1: DY1 Pairing Key */}
              {unlockTab === 'pairing' && (
                <form onSubmit={handleUnlockPairing} className="flex flex-col gap-3.5">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--dy-text)]">
                      Dockyard Sync Key (<code className="font-mono text-[var(--dy-accent)]">DY1:...</code>)
                    </label>
                    <textarea
                      rows={3}
                      value={pairingKey}
                      onChange={(e) => setPairingKey(e.target.value)}
                      placeholder="Paste DY1:... key generated in Dockyard Settings → Sync & Pairing"
                      className="dy-input w-full px-3 py-2 font-mono text-xs"
                      required
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[var(--dy-text)]">
                        Pairing PIN
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        value={pairingPin}
                        onChange={(e) => setPairingPin(e.target.value)}
                        placeholder="6-digit PIN"
                        className="dy-input w-full px-3 py-2 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[var(--dy-text)]">
                        Vault Passphrase <span className="font-normal text-[var(--dy-muted)]">(optional)</span>
                      </label>
                      <input
                        type="password"
                        value={overridePassphrase}
                        onChange={(e) => setOverridePassphrase(e.target.value)}
                        placeholder="Only if not embedded in key"
                        className="dy-input w-full px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-[var(--dy-muted)]">
                    <input
                      type="checkbox"
                      checked={rememberEncryptedKey}
                      onChange={(e) => setRememberEncryptedKey(e.target.checked)}
                      className="accent-[var(--dy-accent)]"
                    />
                    Remember encrypted <code className="font-mono">DY1:</code> string on this browser (PIN is never stored)
                  </label>

                  <button
                    type="submit"
                    disabled={busy}
                    className="dy-btn-primary inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 text-sm"
                  >
                    <KeyRound className="h-4 w-4" />
                    {busy ? 'Decrypting & Pulling Vault…' : 'Unlock Vault'}
                  </button>
                </form>
              )}

              {/* Tab 2: Offline Backup File */}
              {unlockTab === 'file' && (
                <div className="flex flex-col gap-3.5">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[var(--dy-text)]">
                      Decryption Passphrase <span className="font-normal text-[var(--dy-muted)]">(only if file is encrypted)</span>
                    </label>
                    <input
                      type="password"
                      value={filePassphrase}
                      onChange={(e) => setFilePassphrase(e.target.value)}
                      placeholder="Leave empty for standard .dockyard.json exports"
                      className="dy-input w-full px-3 py-2 text-sm"
                    />
                  </div>

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) void handleFileLoad(file);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition ${
                      dragActive
                        ? 'border-[var(--dy-accent)] bg-[var(--dy-accent)]/10'
                        : 'border-[var(--dy-border)] bg-[var(--dy-bg)]/70 hover:border-[var(--dy-accent)]/60'
                    }`}
                  >
                    <Upload className="mx-auto mb-2 h-7 w-7 text-[var(--dy-accent)]" />
                    <p className="text-sm font-semibold">
                      Drop <code className="font-mono text-xs">.dockyard.json</code> or{' '}
                      <code className="font-mono text-xs">.dockyard-session.json</code>
                    </p>
                    <p className="mt-1 text-xs text-[var(--dy-muted)]">
                      or tap to choose a file from your device — processed 100% offline
                    </p>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleFileLoad(file);
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Tab 3: Manual Provider */}
              {unlockTab === 'manual' && (
                <form onSubmit={handleManualConnect} className="flex flex-col gap-3">
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['github-gist', 'GitHub Gist'],
                        ['webdav', 'WebDAV'],
                        ['google-drive', 'Google Drive'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setManualProvider(id)}
                        className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                          manualProvider === id
                            ? 'border-[var(--dy-accent-2)] bg-[var(--dy-accent-2)]/15 text-[var(--dy-accent-2)]'
                            : 'border-[var(--dy-border)] bg-[var(--dy-bg)] text-[var(--dy-muted)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {manualProvider === 'github-gist' && (
                    <>
                      <input
                        type="password"
                        value={gistToken}
                        onChange={(e) => setGistToken(e.target.value)}
                        placeholder="GitHub Personal Access Token (gist scope)"
                        className="dy-input px-3 py-2 text-xs"
                        required
                      />
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <input
                          type="text"
                          value={gistId}
                          onChange={(e) => setGistId(e.target.value)}
                          placeholder="Private Gist ID"
                          className="dy-input px-3 py-2 font-mono text-xs"
                          required
                        />
                        <input
                          type="text"
                          value={gistFilename}
                          onChange={(e) => setGistFilename(e.target.value)}
                          placeholder="dockyard-sync.json"
                          className="dy-input px-3 py-2 font-mono text-xs"
                        />
                      </div>
                    </>
                  )}

                  {manualProvider === 'webdav' && (
                    <>
                      <input
                        type="url"
                        value={webdavUrl}
                        onChange={(e) => setWebdavUrl(e.target.value)}
                        placeholder="WebDAV base URL (requires CORS enabled for browser web access)"
                        className="dy-input px-3 py-2 text-xs"
                        required
                      />
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <input
                          type="text"
                          value={webdavUser}
                          onChange={(e) => setWebdavUser(e.target.value)}
                          placeholder="Username"
                          className="dy-input px-3 py-2 text-xs"
                        />
                        <input
                          type="password"
                          value={webdavPass}
                          onChange={(e) => setWebdavPass(e.target.value)}
                          placeholder="App Password"
                          className="dy-input px-3 py-2 text-xs"
                        />
                      </div>
                      <input
                        type="text"
                        value={webdavPath}
                        onChange={(e) => setWebdavPath(e.target.value)}
                        placeholder="/dockyard/dockyard-sync.json"
                        className="dy-input px-3 py-2 font-mono text-xs"
                      />
                    </>
                  )}

                  {manualProvider === 'google-drive' && (
                    <>
                      <input
                        type="password"
                        value={gdriveToken}
                        onChange={(e) => setGdriveToken(e.target.value)}
                        placeholder="Google OAuth Access Token (drive.appdata)"
                        className="dy-input px-3 py-2 text-xs"
                        required
                      />
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <input
                          type="text"
                          value={gdriveFileId}
                          onChange={(e) => setGdriveFileId(e.target.value)}
                          placeholder="File ID (optional, auto-discovered)"
                          className="dy-input px-3 py-2 font-mono text-xs"
                        />
                        <input
                          type="text"
                          value={gdriveFilename}
                          onChange={(e) => setGdriveFilename(e.target.value)}
                          placeholder="dockyard-sync.json"
                          className="dy-input px-3 py-2 font-mono text-xs"
                        />
                      </div>
                    </>
                  )}

                  <input
                    type="password"
                    value={manualPassphrase}
                    onChange={(e) => setManualPassphrase(e.target.value)}
                    placeholder="E2EE Passphrase (leave empty if unencrypted)"
                    className="dy-input px-3 py-2 text-xs"
                  />

                  <button
                    type="submit"
                    disabled={busy}
                    className="dy-btn-primary inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 text-sm"
                  >
                    <Cloud className="h-4 w-4" />
                    {busy ? 'Connecting…' : 'Connect & Open Read-Only'}
                  </button>
                </form>
              )}

              <div className="border-t border-[var(--dy-border)] pt-4">
                <button
                  type="button"
                  onClick={() => applyVault(createDemoVault(), 'Interactive Demo', null)}
                  className="dy-btn-secondary inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold"
                >
                  <Sparkles className="h-4 w-4 text-[var(--dy-accent)]" />
                  Try Interactive Live Demo (Midnight Harbor Workspace)
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {error && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </div>
            )}

            {/* Search + View Tabs */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-md">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--dy-muted)]" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search bookmarks, sessions, or open desktop tabs… (/)"
                  className="dy-input w-full py-2 pr-3 pl-9 text-sm"
                />
              </div>

              <div className="inline-flex rounded-xl border border-[var(--dy-border)] bg-[var(--dy-surface)] p-1">
                <button
                  type="button"
                  onClick={() => setViewTab('bookmarks')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    viewTab === 'bookmarks'
                      ? 'bg-[var(--dy-accent)] text-[var(--dy-accent-text)]'
                      : 'text-[var(--dy-muted)] hover:text-[var(--dy-text)]'
                  }`}
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  Bookmarks ({totalBookmarks})
                </button>
                <button
                  type="button"
                  onClick={() => setViewTab('sessions')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    viewTab === 'sessions'
                      ? 'bg-[var(--dy-accent)] text-[var(--dy-accent-text)]'
                      : 'text-[var(--dy-muted)] hover:text-[var(--dy-text)]'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  Sessions ({vault.sessions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setViewTab('devices')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    viewTab === 'devices'
                      ? 'bg-[var(--dy-accent)] text-[var(--dy-accent-text)]'
                      : 'text-[var(--dy-muted)] hover:text-[var(--dy-text)]'
                  }`}
                >
                  <Laptop className="h-3.5 w-3.5" />
                  Devices ({totalLiveDeviceTabs})
                </button>
              </div>
            </div>

            {/* Bookmarks Tab */}
            {viewTab === 'bookmarks' && (
              <div className="flex flex-col gap-4">
                {vault.workspaces.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedWorkspaceId('all')}
                      className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                        selectedWorkspaceId === 'all'
                          ? 'border-[var(--dy-accent)] bg-[var(--dy-accent)]/15 text-[var(--dy-accent)]'
                          : 'border-[var(--dy-border)] bg-[var(--dy-surface)] text-[var(--dy-muted)]'
                      }`}
                    >
                      All Workspaces
                    </button>
                    {vault.workspaces.map((ws) => (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => setSelectedWorkspaceId(ws.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                          selectedWorkspaceId === ws.id
                            ? 'border-[var(--dy-accent)] bg-[var(--dy-accent)]/15 text-[var(--dy-accent)]'
                            : 'border-[var(--dy-border)] bg-[var(--dy-surface)] text-[var(--dy-muted)] hover:text-[var(--dy-text)]'
                        }`}
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        {ws.name}
                      </button>
                    ))}
                  </div>
                )}

                {filteredCollections.length === 0 ? (
                  <div className="dy-card py-12 text-center text-sm text-[var(--dy-muted)]">
                    No matching bookmarks found in this vault.
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {filteredCollections.map((col) => (
                      <section key={col.id} className="dy-card flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-2 border-b border-[var(--dy-border)] pb-2.5">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-3.5 w-1 shrink-0 rounded-full"
                              style={{ backgroundColor: col.color || 'var(--dy-accent)' }}
                            />
                            <h2 className="truncate text-sm font-bold">{col.title}</h2>
                          </div>
                          <span className="font-mono text-[11px] text-[var(--dy-muted)]">
                            {col.items.length}
                          </span>
                        </div>

                        <div className="flex flex-col gap-2">
                          {col.items.map((item) =>
                            item.isDivider ? (
                              <div
                                key={item.id}
                                className="pt-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--dy-muted)]"
                              >
                                {item.title}
                              </div>
                            ) : (
                              <div
                                key={item.id}
                                className="dy-surface group flex items-center justify-between gap-2 px-2.5 py-2 transition hover:border-[var(--dy-accent)]"
                              >
                                <a
                                  href={item.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex min-w-0 flex-1 items-start gap-2"
                                >
                                  <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--dy-accent)]" />
                                  <div className="min-w-0 flex-1">
                                    <div className="truncate text-xs font-medium text-[var(--dy-text)] group-hover:text-[var(--dy-accent)]">
                                      {item.title}
                                    </div>
                                    <div className="truncate text-[11px] text-[var(--dy-muted)]">
                                      {safeHostname(item.url)}
                                      {item.note ? ` · ${item.note}` : ''}
                                    </div>
                                  </div>
                                </a>
                                <button
                                  type="button"
                                  onClick={() => copyText(item.id, item.url)}
                                  className="rounded p-1 text-[var(--dy-muted)] hover:bg-[var(--dy-bg)] hover:text-[var(--dy-text)]"
                                  title="Copy link"
                                  aria-label={`Copy link for ${item.title}`}
                                >
                                  {copiedId === item.id ? (
                                    <Check className="h-3.5 w-3.5 text-[var(--dy-accent-2)]" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                            ),
                          )}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Sessions Tab */}
            {viewTab === 'sessions' && (
              <div className="flex flex-col gap-3">
                {filteredSessions.length === 0 ? (
                  <div className="dy-card py-12 text-center text-sm text-[var(--dy-muted)]">
                    No saved sessions match your filter.
                  </div>
                ) : (
                  filteredSessions.map(renderSessionCard)
                )}
              </div>
            )}

            {/* Synced Devices Tab */}
            {viewTab === 'devices' && (
              <div className="grid gap-4 md:grid-cols-2">
                {filteredDevices.length === 0 ? (
                  <div className="dy-card col-span-full py-12 text-center text-sm text-[var(--dy-muted)]">
                    No synced desktop device snapshots found yet. Enable &ldquo;Share Live Open Tabs Across Devices&rdquo; in Dockyard Sync Settings.
                  </div>
                ) : (
                  filteredDevices.map((dev) => (
                    <section key={dev.deviceId} className="dy-card flex flex-col gap-3">
                      <div className="flex items-center justify-between border-b border-[var(--dy-border)] pb-2.5">
                        <div className="flex items-center gap-2">
                          <Laptop className="h-4 w-4 text-[var(--dy-accent-2)]" />
                          <div>
                            <h2 className="text-sm font-bold">{dev.deviceName}</h2>
                            <p className="font-mono text-[10px] text-[var(--dy-muted)]">
                              {dev.browser.toUpperCase()} · {dev.tabCount} open tabs · synced{' '}
                              {formatRelativeTime(dev.updatedAt)}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        {dev.windows.flatMap((win, wIdx) => {
                          const groupMap = new Map(win.tabGroups.map((g) => [g.id, g]));
                          return win.tabs.map((tab, tIdx) => {
                            const grp = tab.groupId !== undefined ? groupMap.get(tab.groupId) : undefined;
                            return (
                              <a
                                key={`${dev.deviceId}_${wIdx}_${tIdx}`}
                                href={tab.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="dy-surface flex items-center justify-between gap-2 px-3 py-2 text-xs transition hover:border-[var(--dy-accent)]"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    {grp && (
                                      <span className="rounded bg-[var(--dy-accent)]/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[var(--dy-accent)]">
                                        {grp.title || 'Group'}
                                      </span>
                                    )}
                                    <span className="truncate font-medium">{tab.title || tab.url}</span>
                                  </div>
                                  <div className="truncate text-[11px] text-[var(--dy-muted)]">
                                    {safeHostname(tab.url)}
                                  </div>
                                </div>
                                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--dy-muted)]" />
                              </a>
                            );
                          });
                        })}
                      </div>
                    </section>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="mt-12 border-t border-[var(--dy-border)] py-6 text-center text-xs text-[var(--dy-muted)]">
        <a
          href="https://github.com/ish4ra/dockyard"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[var(--dy-accent)] hover:underline"
        >
          Dockyard on GitHub
        </a>{' '}
        · MIT License · 100% Client-Side Decryption
      </footer>
    </div>
  );
}
