import Dexie, { type Table } from 'dexie';
import type {
  BookmarkCollection,
  BrowserKind,
  DeviceSnapshot,
  DockyardSettings,
  SavedSession,
  UtilityWidget,
  Workspace,
} from '@/types/schema';

export class DockyardDB extends Dexie {
  workspaces!: Table<Workspace, string>;
  collections!: Table<BookmarkCollection, string>;
  widgets!: Table<UtilityWidget, string>;
  sessions!: Table<SavedSession, string>;
  settings!: Table<DockyardSettings, string>;
  devices!: Table<DeviceSnapshot, string>;

  constructor(name = 'DockyardDB') {
    super(name);
    this.version(1).stores({
      workspaces: 'id, order, updatedAt',
      collections: 'id, workspaceId, order, updatedAt',
      widgets: 'id, workspaceId, type, order',
      sessions: 'id, kind, createdAt, updatedAt, fingerprint',
      settings: 'id',
    });
    this.version(2).stores({
      workspaces: 'id, order, updatedAt',
      collections: 'id, workspaceId, order, updatedAt',
      widgets: 'id, workspaceId, type, order',
      sessions: 'id, kind, createdAt, updatedAt, fingerprint',
      settings: 'id',
      devices: 'deviceId, updatedAt',
    });
  }
}

export const db = new DockyardDB();

export function createId(prefix = 'dy'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function detectBrowserKind(): BrowserKind {
  if (typeof navigator === 'undefined') return 'chromium';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('firefox')) return 'firefox';
  if (ua.includes('chrome')) return 'chrome';
  return 'chromium';
}

export function detectDefaultDeviceName(): string {
  if (typeof navigator === 'undefined') return 'Desktop Browser';
  const ua = navigator.userAgent.toLowerCase();
  const os = ua.includes('mac')
    ? 'Mac'
    : ua.includes('win')
      ? 'Windows PC'
      : ua.includes('linux')
        ? 'Linux'
        : 'Device';
  const br = ua.includes('firefox') ? 'Firefox' : ua.includes('edg') ? 'Edge' : 'Chrome';
  return `${os} · ${br}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function createDefaultSettings(): DockyardSettings {
  const now = Date.now();
  return {
    id: 'singleton',
    themeId: 'harbor', // T1 Midnight Harbor (default)
    styleId: 'glass', // S1 Glass Deck (default)
    colorScheme: 'dark', // Dark (default)
    layoutMode: 'startpage', // Start.me style Startpage (default)
    defaultBookmarkLayout: 'list',
    searchEngineId: 'ddg',
    wallpaperUrl: '',
    wallpaperOpacity: 0.28,
    showSearchBar: true,
    showClockWidget: true,
    showRecentSessionCard: true,
    autoSaveEnabled: true,
    autoSaveIntervalMinutes: 15,
    autoSaveRetention: 40,
    autoSaveOnWindowClose: true,
    defaultLazyRestore: true,
    excludePinnedOnClose: true,
    sync: {
      activeProvider: 'none',
      autoSyncOnSave: true,
      autoSyncIntervalMinutes: 10,
      shareLiveTabsAcrossDevices: true,
      encryptPayload: false,
      githubGist: {
        enabled: false,
        token: '',
        gistId: '',
        filename: 'dockyard-sync.json',
      },
      webdav: {
        enabled: false,
        url: '',
        username: '',
        password: '',
        remotePath: '/dockyard/dockyard-sync.json',
      },
      googleDrive: {
        enabled: false,
        clientId: '',
        accessToken: '',
        fileId: '',
        filename: 'dockyard-sync.json',
      },
    },
    deviceId: createId('dev'),
    deviceName: detectDefaultDeviceName(),
    updatedAt: now,
  };
}

export async function getSettings(database: DockyardDB = db): Promise<DockyardSettings> {
  const existing = await database.settings.get('singleton');
  if (existing) {
    const defaults = createDefaultSettings();
    return {
      ...defaults,
      ...existing,
      deviceName: existing.deviceName || defaults.deviceName,
      sync: {
        ...defaults.sync,
        ...(existing.sync ?? {}),
        githubGist: { ...defaults.sync.githubGist, ...(existing.sync?.githubGist ?? {}) },
        webdav: { ...defaults.sync.webdav, ...(existing.sync?.webdav ?? {}) },
        googleDrive: { ...defaults.sync.googleDrive, ...(existing.sync?.googleDrive ?? {}) },
      },
    };
  }
  const fresh = createDefaultSettings();
  await database.settings.put(fresh);
  return fresh;
}

export async function updateSettings(
  patch: Partial<DockyardSettings>,
  database: DockyardDB = db,
): Promise<DockyardSettings> {
  const current = await getSettings(database);
  const next: DockyardSettings = {
    ...current,
    ...patch,
    id: 'singleton',
    updatedAt: Date.now(),
  };
  await database.settings.put(next);
  return next;
}

let persistentStorageRequested = false;

/**
 * Requests browser persistent storage so IndexedDB bookmarks, workspaces, and
 * saved sessions are protected from automatic eviction under low-disk pressure.
 */
export async function requestPersistentStorage(
  storageManager?: Partial<Pick<StorageManager, 'persisted' | 'persist'>> | null,
): Promise<boolean> {
  const storage =
    storageManager !== undefined
      ? storageManager
      : typeof navigator !== 'undefined'
        ? navigator.storage
        : undefined;

  if (!storage) return false;

  try {
    if (typeof storage.persisted === 'function') {
      const alreadyPersisted = await storage.persisted();
      if (alreadyPersisted) return true;
    }
    if (typeof storage.persist === 'function') {
      return Boolean(await storage.persist());
    }
  } catch {
    // Gracefully ignore when browser policies or restricted contexts reject persistence
  }
  return false;
}

export async function ensureSeedData(database: DockyardDB = db): Promise<void> {
  if (database === db && !persistentStorageRequested && typeof window !== 'undefined') {
    persistentStorageRequested = true;
    void requestPersistentStorage();
  }
  await getSettings(database);
  const workspaceCount = await database.workspaces.count();
  if (workspaceCount > 0) return;

  const now = Date.now();
  const wsHome: Workspace = {
    id: 'ws_home',
    name: 'Home',
    icon: 'Compass',
    order: 0,
    columns: 3,
    createdAt: now,
    updatedAt: now,
  };
  const wsDev: Workspace = {
    id: 'ws_dev',
    name: 'Development',
    icon: 'Code2',
    order: 1,
    columns: 3,
    createdAt: now,
    updatedAt: now,
  };
  const wsResearch: Workspace = {
    id: 'ws_research',
    name: 'Research',
    icon: 'BookOpen',
    order: 2,
    columns: 3,
    createdAt: now,
    updatedAt: now,
  };

  await database.workspaces.bulkPut([wsHome, wsDev, wsResearch]);

  const starterCollections: BookmarkCollection[] = [
    {
      id: 'col_daily',
      workspaceId: wsHome.id,
      title: 'Daily Launchpad',
      color: '#38BDF8',
      order: 0,
      displayLayout: 'list',
      iconSize: 'sm',
      tags: ['core', 'daily'],
      createdAt: now,
      updatedAt: now,
      items: [
        { id: createId('bm'), title: 'GitHub', url: 'https://github.com', tags: ['dev'], createdAt: now },
        { id: createId('bm'), title: 'Gmail', url: 'https://mail.google.com', tags: ['mail'], createdAt: now },
        { id: createId('bm'), title: 'YouTube', url: 'https://www.youtube.com', tags: ['media'], createdAt: now },
        { id: createId('bm'), title: 'Reddit', url: 'https://www.reddit.com', tags: ['community'], createdAt: now },
        { id: createId('bm'), title: 'Wikipedia', url: 'https://en.wikipedia.org', tags: ['reference'], createdAt: now },
      ],
    },
    {
      id: 'col_dev_docs',
      workspaceId: wsHome.id,
      title: 'Engineering & Docs',
      color: '#2DD4BF',
      order: 1,
      displayLayout: 'list',
      iconSize: 'sm',
      tags: ['dev', 'docs'],
      createdAt: now,
      updatedAt: now,
      items: [
        { id: createId('bm'), title: 'MDN Web Docs', url: 'https://developer.mozilla.org', tags: ['docs'], createdAt: now },
        { id: createId('bm'), title: 'WXT Extension Framework', url: 'https://wxt.dev', tags: ['extensions'], createdAt: now },
        { id: createId('bm'), title: 'Tailwind CSS', url: 'https://tailwindcss.com', tags: ['css'], createdAt: now },
        { id: createId('bm'), title: 'TypeScript Docs', url: 'https://www.typescriptlang.org/docs/', tags: ['ts'], createdAt: now },
      ],
    },
    {
      id: 'col_tools',
      workspaceId: wsHome.id,
      title: 'Quick Tools',
      color: '#F59E0B',
      order: 2,
      displayLayout: 'icons',
      iconSize: 'md',
      tags: ['tools'],
      createdAt: now,
      updatedAt: now,
      items: [
        { id: createId('bm'), title: 'Excalidraw', url: 'https://excalidraw.com', tags: ['design'], createdAt: now },
        { id: createId('bm'), title: 'Regex101', url: 'https://regex101.com', tags: ['dev'], createdAt: now },
        { id: createId('bm'), title: 'CyberChef', url: 'https://gchq.github.io/CyberChef/', tags: ['security'], createdAt: now },
        { id: createId('bm'), title: 'Transform Tools', url: 'https://transform.tools', tags: ['dev'], createdAt: now },
        { id: createId('bm'), title: 'Can I Use', url: 'https://caniuse.com', tags: ['web'], createdAt: now },
        { id: createId('bm'), title: 'Squoosh', url: 'https://squoosh.app', tags: ['media'], createdAt: now },
      ],
    },
    {
      id: 'col_dev_repos',
      workspaceId: wsDev.id,
      title: 'Open Source & CI',
      color: '#34D399',
      order: 0,
      displayLayout: 'tiles',
      iconSize: 'md',
      tags: ['git', 'oss'],
      createdAt: now,
      updatedAt: now,
      items: [
        { id: createId('bm'), title: 'GitHub Trending', url: 'https://github.com/trending', tags: ['oss'], createdAt: now },
        { id: createId('bm'), title: 'Chrome Web Store Dev', url: 'https://chrome.google.com/webstore/devconsole', tags: ['chrome'], createdAt: now },
        { id: createId('bm'), title: 'Firefox Add-on Hub', url: 'https://addons.mozilla.org/developers/', tags: ['firefox'], createdAt: now },
        { id: createId('bm'), title: 'Bundlephobia', url: 'https://bundlephobia.com', tags: ['npm'], createdAt: now },
      ],
    },
    {
      id: 'col_research_links',
      workspaceId: wsResearch.id,
      title: 'Reading & Self-Hosting',
      color: '#A78BFA',
      order: 0,
      displayLayout: 'list',
      iconSize: 'sm',
      tags: ['reading'],
      createdAt: now,
      updatedAt: now,
      items: [
        { id: createId('bm'), title: 'Hacker News', url: 'https://news.ycombinator.com', tags: ['tech'], createdAt: now },
        { id: createId('bm'), title: 'Awesome Self-Hosted', url: 'https://selfh.st', tags: ['homelab'], createdAt: now },
        { id: createId('bm'), title: 'Privacy Guides', url: 'https://www.privacyguides.org', tags: ['privacy'], createdAt: now },
      ],
    },
  ];

  await database.collections.bulkPut(starterCollections);

  const starterWidgets: UtilityWidget[] = [
    {
      id: 'wg_tasks_home',
      workspaceId: wsHome.id,
      type: 'tasks',
      title: 'Quick Tasks',
      order: 0,
      enabled: true,
      tasks: [
        { id: createId('tsk'), text: 'Import existing browser bookmarks or Toby JSON', done: false },
        { id: createId('tsk'), text: 'Try switching Board ↔ Dock mode', done: false },
        { id: createId('tsk'), text: 'Pair another browser using DY1 Sync Key & QR', done: false },
      ],
      updatedAt: now,
    },
    {
      id: 'wg_notes_home',
      workspaceId: wsHome.id,
      type: 'notes',
      title: 'Scratchpad',
      order: 1,
      enabled: true,
      content:
        'Welcome to Dockyard!\n\n• Press Ctrl/Cmd + K to search bookmarks, sessions, and open tabs across devices\n• Click Save Session to snapshot your windows (with Tab Groups)\n• Connect GitHub Gist, WebDAV, or Google Drive in Settings',
      updatedAt: now,
    },
  ];

  await database.widgets.bulkPut(starterWidgets);
}
