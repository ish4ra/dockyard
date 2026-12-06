import { decryptSyncText, isEncryptedSyncPayload } from '@/lib/sync/crypto';
import { pullFromGitHubGist } from '@/lib/sync/github-gist';
import { pullFromGoogleDrive } from '@/lib/sync/google-drive';
import { decodePairingKey, type PairingBundle } from '@/lib/sync/pairing';
import { pullFromWebDAV } from '@/lib/sync/webdav';
import type {
  BookmarkCollection,
  ColorScheme,
  DeviceSnapshot,
  DockyardFullBackupEnvelope,
  DockyardSessionExportEnvelope,
  SavedSession,
  StyleId,
  ThemeId,
  Workspace,
} from '@/types/schema';

export interface CompanionVaultData {
  sourceFormat: 'dockyard-backup' | 'dockyard-session' | 'demo';
  exportedAt: number;
  appVersion: string;
  wasEncrypted: boolean;
  workspaces: Workspace[];
  collections: BookmarkCollection[];
  sessions: SavedSession[];
  devices: DeviceSnapshot[];
  appearance: {
    themeId: ThemeId;
    styleId: StyleId;
    colorScheme: ColorScheme;
  };
}

export interface ManualProviderRequest {
  provider: 'github-gist' | 'webdav' | 'google-drive';
  passphrase?: string;
  githubGist?: {
    token: string;
    gistId: string;
    filename: string;
  };
  webdav?: {
    url: string;
    username: string;
    password: string;
    remotePath: string;
  };
  googleDrive?: {
    accessToken: string;
    fileId: string;
    filename: string;
  };
}

function sanitizeCollections(collections: BookmarkCollection[]): BookmarkCollection[] {
  return collections
    .filter((c) => !c.deletedAt)
    .map((c) => ({
      ...c,
      items: (c.items ?? []).filter((item) => !item.deletedAt),
    }))
    .sort((a, b) => a.order - b.order);
}

export async function parseVaultText(
  rawText: string,
  passphrase = '',
): Promise<CompanionVaultData> {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Vault content is empty.');
  }

  const wasEncrypted = isEncryptedSyncPayload(trimmed);
  const plaintext = wasEncrypted ? await decryptSyncText(trimmed, passphrase.trim()) : trimmed;

  type ParsedDockyardFile =
    | Partial<DockyardFullBackupEnvelope>
    | Partial<DockyardSessionExportEnvelope>;

  let parsed: ParsedDockyardFile;
  try {
    parsed = JSON.parse(plaintext) as ParsedDockyardFile;
  } catch {
    throw new Error('Invalid JSON payload. Expected a Dockyard backup or session export.');
  }

  if (parsed.format === 'dockyard-backup') {
    const backup = parsed as Partial<DockyardFullBackupEnvelope>;
    const workspaces = (Array.isArray(backup.workspaces) ? backup.workspaces : [])
      .filter((w) => !w.deletedAt)
      .sort((a, b) => a.order - b.order);
    const collections = sanitizeCollections(
      Array.isArray(backup.collections) ? backup.collections : [],
    );
    const sessions = (Array.isArray(backup.sessions) ? backup.sessions : [])
      .filter((s) => !s.deletedAt)
      .sort((a, b) => b.createdAt - a.createdAt);
    const devices = (Array.isArray(backup.devices) ? backup.devices : []).sort(
      (a, b) => b.updatedAt - a.updatedAt,
    );

    return {
      sourceFormat: 'dockyard-backup',
      exportedAt: backup.exportedAt || Date.now(),
      appVersion: backup.appVersion || '0.2.0',
      wasEncrypted,
      workspaces,
      collections,
      sessions,
      devices,
      appearance: {
        themeId: backup.settings?.themeId || 'harbor',
        styleId: backup.settings?.styleId || 'glass',
        colorScheme: backup.settings?.colorScheme || 'dark',
      },
    };
  }

  if (parsed.format === 'dockyard-session') {
    const sessionFile = parsed as Partial<DockyardSessionExportEnvelope>;
    const sessions = (Array.isArray(sessionFile.sessions) ? sessionFile.sessions : [])
      .filter((s) => !s.deletedAt)
      .sort((a, b) => b.createdAt - a.createdAt);
    return {
      sourceFormat: 'dockyard-session',
      exportedAt: sessionFile.exportedAt || Date.now(),
      appVersion: sessionFile.appVersion || '0.2.0',
      wasEncrypted,
      workspaces: [],
      collections: [],
      sessions,
      devices: [],
      appearance: {
        themeId: 'harbor',
        styleId: 'glass',
        colorScheme: 'dark',
      },
    };
  }

  throw new Error(
    'Unrecognized Dockyard file format. Use a synced vault, .dockyard.json backup, or .dockyard-session.json export.',
  );
}

export async function pullVaultFromBundle(
  bundle: PairingBundle,
  overridePassphrase = '',
): Promise<{ vault: CompanionVaultData; providerLabel: string }> {
  const passphrase = overridePassphrase.trim() || bundle.e2eePassphrase || '';

  if (bundle.provider === 'github-gist' && bundle.githubGist) {
    const res = await pullFromGitHubGist({
      enabled: true,
      token: bundle.githubGist.token,
      gistId: bundle.githubGist.gistId,
      filename: bundle.githubGist.filename || 'dockyard-sync.json',
    });
    const vault = await parseVaultText(res.payload, passphrase);
    return { vault, providerLabel: 'Private GitHub Gist' };
  }

  if (bundle.provider === 'webdav' && bundle.webdav) {
    const res = await pullFromWebDAV({
      enabled: true,
      url: bundle.webdav.url,
      username: bundle.webdav.username,
      password: bundle.webdav.password,
      remotePath: bundle.webdav.remotePath || '/dockyard/dockyard-sync.json',
    });
    const vault = await parseVaultText(res.payload, passphrase);
    return { vault, providerLabel: 'WebDAV Vault' };
  }

  if (bundle.provider === 'google-drive' && bundle.googleDrive) {
    const res = await pullFromGoogleDrive({
      enabled: true,
      clientId: bundle.googleDrive.clientId || '',
      accessToken: bundle.googleDrive.accessToken,
      fileId: bundle.googleDrive.fileId,
      filename: bundle.googleDrive.filename || 'dockyard-sync.json',
    });
    const vault = await parseVaultText(res.payload, passphrase);
    return { vault, providerLabel: 'Google Drive AppData' };
  }

  throw new Error('Sync Key is missing provider credentials.');
}

export async function loadVaultFromPairingKey(
  rawKey: string,
  pin: string,
  overridePassphrase = '',
): Promise<{ vault: CompanionVaultData; bundle: PairingBundle; providerLabel: string }> {
  const bundle = await decodePairingKey(rawKey, pin);
  const { vault, providerLabel } = await pullVaultFromBundle(bundle, overridePassphrase);
  return { vault, bundle, providerLabel };
}

export async function loadVaultFromManualConfig(
  req: ManualProviderRequest,
): Promise<{ vault: CompanionVaultData; bundle: PairingBundle; providerLabel: string }> {
  const bundle: PairingBundle = {
    v: 1,
    provider: req.provider,
    encryptPayload: Boolean(req.passphrase?.trim()),
    ...(req.passphrase?.trim() ? { e2eePassphrase: req.passphrase.trim() } : {}),
    ...(req.githubGist ? { githubGist: req.githubGist } : {}),
    ...(req.webdav ? { webdav: req.webdav } : {}),
    ...(req.googleDrive
      ? { googleDrive: { clientId: '', ...req.googleDrive } }
      : {}),
  };
  const { vault, providerLabel } = await pullVaultFromBundle(bundle, req.passphrase || '');
  return { vault, bundle, providerLabel };
}

export function createDemoVault(): CompanionVaultData {
  const now = Date.now();
  return {
    sourceFormat: 'demo',
    exportedAt: now - 120_000,
    appVersion: '0.2.0',
    wasEncrypted: true,
    appearance: {
      themeId: 'harbor',
      styleId: 'glass',
      colorScheme: 'dark',
    },
    workspaces: [
      {
        id: 'demo_home',
        name: 'Home Deck',
        icon: 'Compass',
        order: 0,
        columns: 3,
        createdAt: now - 86_400_000,
        updatedAt: now - 300_000,
      },
      {
        id: 'demo_dev',
        name: 'Engineering Lab',
        icon: 'Code',
        order: 1,
        columns: 3,
        createdAt: now - 86_400_000,
        updatedAt: now - 600_000,
      },
    ],
    collections: [
      {
        id: 'demo_col_daily',
        workspaceId: 'demo_home',
        title: 'Daily Launchpad',
        color: '#38BDF8',
        order: 0,
        displayLayout: 'list',
        iconSize: 'sm',
        tags: ['core', 'daily'],
        createdAt: now - 86_400_000,
        updatedAt: now - 300_000,
        items: [
          {
            id: 'dm_1',
            title: 'Dockyard Repository on GitHub',
            url: 'https://github.com/ish4ra/dockyard',
            note: 'Cross-browser Startpage, Bookmark & Session Manager',
            tags: ['oss', 'mv3'],
            createdAt: now - 80_000_000,
          },
          {
            id: 'dm_2',
            title: 'MDN Web Docs — WebExtensions',
            url: 'https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions',
            note: 'Manifest V3 cross-browser API reference',
            tags: ['docs'],
            createdAt: now - 70_000_000,
          },
          {
            id: 'dm_3',
            title: 'WXT Framework Documentation',
            url: 'https://wxt.dev',
            note: 'Unified Chrome & Firefox MV3 build pipeline',
            tags: ['build'],
            createdAt: now - 60_000_000,
          },
        ],
      },
      {
        id: 'demo_col_sync',
        workspaceId: 'demo_home',
        title: 'BYOS Sync & Privacy',
        color: '#2DD4BF',
        order: 1,
        displayLayout: 'list',
        iconSize: 'sm',
        tags: ['sync', 'security'],
        createdAt: now - 86_400_000,
        updatedAt: now - 400_000,
        items: [
          {
            id: 'dm_4',
            title: 'GitHub Gists',
            url: 'https://gist.github.com',
            note: 'Zero-cost private sync vault using gist PAT',
            tags: ['gist'],
            createdAt: now - 50_000_000,
          },
          {
            id: 'dm_5',
            title: 'Nextcloud WebDAV Docs',
            url: 'https://docs.nextcloud.com',
            note: 'Self-hosted WebDAV sync setup',
            tags: ['webdav'],
            createdAt: now - 40_000_000,
          },
        ],
      },
      {
        id: 'demo_col_eng',
        workspaceId: 'demo_dev',
        title: 'Frontend & Crypto References',
        color: '#A78BFA',
        order: 0,
        displayLayout: 'list',
        iconSize: 'sm',
        tags: ['dev'],
        createdAt: now - 86_400_000,
        updatedAt: now - 500_000,
        items: [
          {
            id: 'dm_6',
            title: 'Tailwind CSS v4',
            url: 'https://tailwindcss.com/docs',
            note: 'Design token utilities',
            tags: ['css'],
            createdAt: now - 35_000_000,
          },
          {
            id: 'dm_7',
            title: 'Web Crypto API (SubtleCrypto)',
            url: 'https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto',
            note: 'Client-side AES-GCM-256 + PBKDF2-SHA256',
            tags: ['crypto'],
            createdAt: now - 30_000_000,
          },
        ],
      },
    ],
    sessions: [
      {
        id: 'demo_sess_1',
        name: 'Extension Release Sprint',
        kind: 'manual',
        tags: ['release', 'mv3'],
        notes: 'Captured before switching from Mac to Windows PC',
        tabCount: 4,
        windowCount: 1,
        fingerprint: 'demo-fp-1',
        checksum: 'demo-sha256-1',
        originDeviceName: 'M1 Mac · Firefox',
        originBrowser: 'firefox',
        createdAt: now - 1_800_000,
        updatedAt: now - 1_800_000,
        windows: [
          {
            tabGroups: [{ id: 1, title: 'Store Submission', color: 'cyan', collapsed: false }],
            tabs: [
              { title: 'Chrome Web Store Developer Dashboard', url: 'https://chrome.google.com/webstore/devconsole', pinned: true, index: 0 },
              { title: 'Firefox Add-on Developer Hub (AMO)', url: 'https://addons.mozilla.org/developers/', pinned: false, groupId: 1, index: 1 },
              { title: 'Dockyard CI Actions', url: 'https://github.com/ish4ra/dockyard/actions', pinned: false, groupId: 1, index: 2 },
              { title: 'Vitest Documentation', url: 'https://vitest.dev', pinned: false, index: 3 },
            ],
          },
        ],
      },
      {
        id: 'demo_sess_2',
        name: 'Auto-Save Recovery Snapshot',
        kind: 'auto-interval',
        tags: ['auto-save'],
        tabCount: 2,
        windowCount: 1,
        fingerprint: 'demo-fp-2',
        checksum: 'demo-sha256-2',
        originDeviceName: 'Windows PC · Chrome',
        originBrowser: 'chrome',
        createdAt: now - 7_200_000,
        updatedAt: now - 7_200_000,
        windows: [
          {
            tabGroups: [],
            tabs: [
              { title: 'Dexie.js IndexedDB Docs', url: 'https://dexie.org', pinned: false, index: 0 },
              { title: 'Lucide Icon Set', url: 'https://lucide.dev/icons', pinned: false, index: 1 },
            ],
          },
        ],
      },
    ],
    devices: [
      {
        deviceId: 'demo_mac_ff',
        deviceName: 'M1 Mac · Firefox',
        browser: 'firefox',
        tabCount: 3,
        windowCount: 1,
        updatedAt: now - 180_000,
        windows: [
          {
            tabGroups: [{ id: 10, title: 'Dockyard', color: 'blue', collapsed: false }],
            tabs: [
              { title: 'ish4ra/dockyard — GitHub', url: 'https://github.com/ish4ra/dockyard', pinned: true, index: 0 },
              { title: 'Firefox MV3 Tab Groups Spec', url: 'https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/tabGroups', pinned: false, groupId: 10, index: 1 },
              { title: 'GitHub Pages Deployments', url: 'https://docs.github.com/en/pages', pinned: false, index: 2 },
            ],
          },
        ],
      },
      {
        deviceId: 'demo_win_chrome',
        deviceName: 'Windows PC · Chrome',
        browser: 'chrome',
        tabCount: 2,
        windowCount: 1,
        updatedAt: now - 540_000,
        windows: [
          {
            tabGroups: [],
            tabs: [
              { title: 'React 19 Release Notes', url: 'https://react.dev', pinned: false, index: 0 },
              { title: 'Vite 8 Performance Guide', url: 'https://vite.dev', pinned: false, index: 1 },
            ],
          },
        ],
      },
    ],
  };
}
