export type ThemeId = 'harbor' | 'emerald' | 'beacon' | 'nordic' | 'cosmic';
export type StyleId = 'glass' | 'precision' | 'bento' | 'compact';
export type ColorScheme = 'dark' | 'light';
export type LayoutMode = 'startpage' | 'toby';
export type BookmarkDisplayLayout = 'list' | 'icons' | 'tiles' | 'cloud';
export type IconSize = 'sm' | 'md' | 'lg' | 'none';
export type BrowserKind = 'chrome' | 'firefox' | 'chromium';

export interface Workspace {
  id: string;
  name: string;
  icon: string;
  order: number;
  columns: 2 | 3 | 4;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  favicon?: string;
  note?: string;
  tags: string[];
  groupName?: string;
  isDivider?: boolean;
  createdAt: number;
  updatedAt?: number;
  deletedAt?: number;
}

export interface BookmarkCollection {
  id: string;
  workspaceId: string;
  title: string;
  color: string;
  order: number;
  displayLayout: BookmarkDisplayLayout;
  iconSize: IconSize;
  collapsed?: boolean;
  tags: string[];
  items: BookmarkItem[];
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export type WidgetType = 'notes' | 'tasks' | 'pomodoro';

export interface TaskItem {
  id: string;
  text: string;
  done: boolean;
}

export interface UtilityWidget {
  id: string;
  workspaceId: string;
  type: WidgetType;
  title: string;
  order: number;
  enabled: boolean;
  content?: string;
  tasks?: TaskItem[];
  pomodoroMinutes?: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface SavedTabGroup {
  id: number;
  title: string;
  color: string;
  collapsed: boolean;
}

export interface SavedTab {
  title: string;
  url: string;
  favIconUrl?: string;
  pinned: boolean;
  active?: boolean;
  groupId?: number;
  index: number;
}

export interface SavedWindow {
  id?: number;
  focused?: boolean;
  incognito?: boolean;
  width?: number;
  height?: number;
  left?: number;
  top?: number;
  tabGroups: SavedTabGroup[];
  tabs: SavedTab[];
}

export type SessionKind = 'manual' | 'auto-interval' | 'auto-window-close' | 'imported';

export interface SavedSession {
  id: string;
  name: string;
  kind: SessionKind;
  tags: string[];
  notes?: string;
  tabCount: number;
  windowCount: number;
  windows: SavedWindow[];
  fingerprint: string;
  checksum: string;
  originDeviceName?: string;
  originBrowser?: BrowserKind;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface DeviceSnapshot {
  deviceId: string;
  deviceName: string;
  browser: BrowserKind;
  tabCount: number;
  windowCount: number;
  windows: SavedWindow[];
  updatedAt: number;
}

export interface SearchEngineOption {
  id: string;
  name: string;
  urlTemplate: string;
  shortcut: string;
}

export interface GitHubGistSyncConfig {
  enabled: boolean;
  token: string;
  gistId: string;
  filename: string;
  lastSyncedAt?: number;
  lastEtag?: string;
}

export interface WebDAVSyncConfig {
  enabled: boolean;
  url: string;
  username: string;
  password: string;
  remotePath: string;
  lastSyncedAt?: number;
}

export interface GoogleDriveSyncConfig {
  enabled: boolean;
  clientId: string;
  accessToken: string;
  fileId: string;
  filename: string;
  lastSyncedAt?: number;
}

export type SyncProviderId = 'none' | 'github-gist' | 'webdav' | 'google-drive';

export interface SyncSettings {
  activeProvider: SyncProviderId;
  autoSyncOnSave: boolean;
  autoSyncIntervalMinutes: number;
  shareLiveTabsAcrossDevices: boolean;
  encryptPayload: boolean;
  passphraseHint?: string;
  githubGist: GitHubGistSyncConfig;
  webdav: WebDAVSyncConfig;
  googleDrive: GoogleDriveSyncConfig;
}

export interface DockyardSettings {
  id: 'singleton';
  themeId: ThemeId;
  styleId: StyleId;
  colorScheme: ColorScheme;
  layoutMode: LayoutMode;
  defaultBookmarkLayout: BookmarkDisplayLayout;
  searchEngineId: string;
  wallpaperUrl: string;
  wallpaperOpacity: number;
  showSearchBar: boolean;
  showClockWidget: boolean;
  showRecentSessionCard: boolean;
  autoSaveEnabled: boolean;
  autoSaveIntervalMinutes: number;
  autoSaveRetention: number;
  autoSaveOnWindowClose: boolean;
  defaultLazyRestore: boolean;
  excludePinnedOnClose: boolean;
  sync: SyncSettings;
  deviceId: string;
  deviceName: string;
  updatedAt: number;
}

export interface DockyardSessionExportEnvelope {
  format: 'dockyard-session';
  version: 1;
  exportedAt: number;
  appVersion: string;
  sessions: SavedSession[];
}

export interface DockyardFullBackupEnvelope {
  format: 'dockyard-backup';
  version: 2 | 1;
  exportedAt: number;
  appVersion: string;
  workspaces: Workspace[];
  collections: BookmarkCollection[];
  widgets: UtilityWidget[];
  sessions: SavedSession[];
  devices?: DeviceSnapshot[];
  settings?: Partial<DockyardSettings>;
}

export interface LiveOpenTab {
  id: number;
  windowId: number;
  index: number;
  title: string;
  url: string;
  favIconUrl?: string;
  pinned: boolean;
  active: boolean;
  discarded?: boolean;
  groupId?: number;
  groupTitle?: string;
  groupColor?: string;
}

export interface LiveOpenWindow {
  windowId: number;
  focused: boolean;
  tabs: LiveOpenTab[];
}
