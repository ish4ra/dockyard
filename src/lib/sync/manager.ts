import {
  db,
  detectBrowserKind,
  type DockyardDB,
  getSettings,
  updateSettings,
} from '@/lib/db';
import { captureBrowserWindows, requestOriginsHostPermissions } from '@/lib/browser-api';
import { countTabsInWindows } from '@/lib/sessions';
import { decryptSyncText, encryptSyncText } from '@/lib/sync/crypto';
import { mergeDockyardSnapshots, type MergeStats } from '@/lib/sync/merge';
import { decodePairingKey } from '@/lib/sync/pairing';
import {
  pullFromGitHubGist,
  pushToGitHubGist,
  testGitHubGistConnection,
} from '@/lib/sync/github-gist';
import { pullFromWebDAV, pushToWebDAV, testWebDAVConnection } from '@/lib/sync/webdav';
import {
  pullFromGoogleDrive,
  pushToGoogleDrive,
  testGoogleDriveConnection,
} from '@/lib/sync/google-drive';
import { APP_VERSION } from '@/lib/version';
import type { DeviceSnapshot, DockyardFullBackupEnvelope, DockyardSettings } from '@/types/schema';

export async function captureCurrentDeviceHeartbeat(
  database: DockyardDB = db,
): Promise<DeviceSnapshot | null> {
  const settings = await getSettings(database);
  if (!settings.sync.shareLiveTabsAcrossDevices) return null;

  const { windows } = await captureBrowserWindows({ scope: 'all' });
  const snapshot: DeviceSnapshot = {
    deviceId: settings.deviceId,
    deviceName: settings.deviceName || 'Desktop Browser',
    browser: detectBrowserKind(),
    tabCount: countTabsInWindows(windows),
    windowCount: windows.length,
    windows,
    updatedAt: Date.now(),
  };

  await database.devices.put(snapshot);
  return snapshot;
}

async function buildSyncPayloadEnvelope(database: DockyardDB): Promise<DockyardFullBackupEnvelope> {
  const [workspaces, collections, widgets, sessions, devices, settings] = await Promise.all([
    database.workspaces.toArray(),
    database.collections.toArray(),
    database.widgets.toArray(),
    database.sessions.toArray(),
    database.devices.toArray(),
    getSettings(database),
  ]);

  return {
    format: 'dockyard-backup',
    version: 2,
    exportedAt: Date.now(),
    appVersion: APP_VERSION,
    workspaces,
    collections,
    widgets,
    sessions,
    devices,
    settings: {
      themeId: settings.themeId,
      styleId: settings.styleId,
      colorScheme: settings.colorScheme,
      layoutMode: settings.layoutMode,
      searchEngineId: settings.searchEngineId,
      wallpaperUrl: settings.wallpaperUrl,
      wallpaperOpacity: settings.wallpaperOpacity,
    },
  };
}

async function ensureProviderHostPermission(
  settings: DockyardSettings,
  interactive = true,
): Promise<boolean> {
  const { activeProvider, webdav } = settings.sync;
  if (activeProvider === 'github-gist') {
    return requestOriginsHostPermissions(
      ['https://api.github.com/', 'https://gist.githubusercontent.com/'],
      interactive,
    );
  }
  if (activeProvider === 'google-drive') {
    return requestOriginsHostPermissions(['https://www.googleapis.com/'], interactive);
  }
  if (activeProvider === 'webdav' && webdav.url.trim()) {
    return requestOriginsHostPermissions([webdav.url.trim()], interactive);
  }
  return false;
}

export async function testActiveSyncProvider(database: DockyardDB = db): Promise<{
  ok: boolean;
  message: string;
}> {
  const settings = await getSettings(database);
  const { activeProvider, githubGist, webdav, googleDrive } = settings.sync;

  if (activeProvider === 'none') {
    return { ok: false, message: 'No sync provider selected. Choose GitHub Gist, WebDAV, or Google Drive.' };
  }

  const granted = await ensureProviderHostPermission(settings);
  if (!granted) {
    return { ok: false, message: 'Host permission for your sync provider was denied.' };
  }

  if (activeProvider === 'github-gist') {
    return testGitHubGistConnection(githubGist);
  }
  if (activeProvider === 'webdav') {
    return testWebDAVConnection(webdav);
  }
  return testGoogleDriveConnection(googleDrive);
}

async function pullRawFromProvider(settings: DockyardSettings): Promise<{ payload: string; fileId?: string } | null> {
  const { activeProvider, githubGist, webdav, googleDrive } = settings.sync;
  try {
    if (activeProvider === 'github-gist') {
      if (!githubGist.gistId.trim()) return null;
      const res = await pullFromGitHubGist(githubGist);
      return { payload: res.payload };
    }
    if (activeProvider === 'webdav') {
      const res = await pullFromWebDAV(webdav);
      return { payload: res.payload };
    }
    if (activeProvider === 'google-drive') {
      const res = await pullFromGoogleDrive(googleDrive);
      return { payload: res.payload, fileId: res.fileId };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('404') || msg.includes('No remote') || msg.includes('Push first') || msg.includes('Push from a device first')) {
      return null;
    }
    throw err;
  }
  return null;
}

async function pushRawToProvider(
  settings: DockyardSettings,
  payloadText: string,
  database: DockyardDB,
): Promise<{ message: string; syncedAt: number }> {
  const { activeProvider, githubGist, webdav, googleDrive } = settings.sync;

  if (activeProvider === 'github-gist') {
    const res = await pushToGitHubGist(githubGist, payloadText);
    await updateSettings(
      {
        sync: {
          ...settings.sync,
          githubGist: {
            ...githubGist,
            enabled: true,
            gistId: res.gistId,
            lastSyncedAt: res.syncedAt,
            lastEtag: res.etag,
          },
        },
      },
      database,
    );
    return {
      message: `Synced with Private GitHub Gist (${res.gistId.slice(0, 8)}…)`,
      syncedAt: res.syncedAt,
    };
  }

  if (activeProvider === 'google-drive') {
    const res = await pushToGoogleDrive(googleDrive, payloadText);
    await updateSettings(
      {
        sync: {
          ...settings.sync,
          googleDrive: {
            ...googleDrive,
            enabled: true,
            fileId: res.fileId,
            lastSyncedAt: res.syncedAt,
          },
        },
      },
      database,
    );
    return {
      message: 'Synced with Google Drive AppData vault',
      syncedAt: res.syncedAt,
    };
  }

  const res = await pushToWebDAV(webdav, payloadText);
  await updateSettings(
    {
      sync: {
        ...settings.sync,
        webdav: {
          ...webdav,
          enabled: true,
          lastSyncedAt: res.syncedAt,
        },
      },
    },
    database,
  );
  return {
    message: `Synced with WebDAV (${webdav.remotePath || '/dockyard/dockyard-sync.json'})`,
    syncedAt: res.syncedAt,
  };
}

/**
 * Bi-directional 3-way tombstone sync:
 * 1. Captures current device's live open tabs heartbeat
 * 2. Pulls remote vault (if present) and runs tombstone-aware merge
 * 3. Persists merged data into local IndexedDB
 * 4. Pushes merged snapshot back to GitHub Gist / WebDAV / Google Drive
 */
export async function syncNowBiDirectional(
  passphrase = '',
  database: DockyardDB = db,
  options: { interactive?: boolean } = {},
): Promise<{ message: string; stats: MergeStats; syncedAt: number }> {
  const settings = await getSettings(database);
  const { activeProvider, encryptPayload } = settings.sync;

  if (activeProvider === 'none') {
    throw new Error('Select GitHub Gist, WebDAV, or Google Drive in Sync Settings first.');
  }
  if (encryptPayload && !passphrase.trim()) {
    throw new Error('Encryption is enabled — enter your sync passphrase to sync.');
  }

  const granted = await ensureProviderHostPermission(settings, options.interactive ?? true);
  if (!granted) {
    throw new Error('Host permission for your sync provider was denied.');
  }

  await captureCurrentDeviceHeartbeat(database).catch(() => {});

  const localEnv = await buildSyncPayloadEnvelope(database);
  let stats: MergeStats = {
    workspacesMerged: localEnv.workspaces.filter((w) => !w.deletedAt).length,
    collectionsMerged: localEnv.collections.filter((c) => !c.deletedAt).length,
    widgetsMerged: localEnv.widgets.filter((w) => !w.deletedAt).length,
    sessionsMerged: localEnv.sessions.filter((s) => !s.deletedAt).length,
    devicesMerged: (localEnv.devices ?? []).length,
  };

  const remoteRaw = await pullRawFromProvider(settings);
  let finalSnapshot = {
    workspaces: localEnv.workspaces,
    collections: localEnv.collections,
    widgets: localEnv.widgets,
    sessions: localEnv.sessions,
    devices: localEnv.devices ?? [],
  };

  if (remoteRaw?.payload) {
    const decrypted = await decryptSyncText(remoteRaw.payload, passphrase);
    const parsedRemote = JSON.parse(decrypted) as Partial<DockyardFullBackupEnvelope>;
    if (parsedRemote.format === 'dockyard-backup') {
      const mergeResult = mergeDockyardSnapshots(finalSnapshot, {
        workspaces: Array.isArray(parsedRemote.workspaces) ? parsedRemote.workspaces : [],
        collections: Array.isArray(parsedRemote.collections) ? parsedRemote.collections : [],
        widgets: Array.isArray(parsedRemote.widgets) ? parsedRemote.widgets : [],
        sessions: Array.isArray(parsedRemote.sessions) ? parsedRemote.sessions : [],
        devices: Array.isArray(parsedRemote.devices) ? parsedRemote.devices : [],
      });
      finalSnapshot = mergeResult.merged;
      stats = mergeResult.stats;

      await database.transaction(
        'rw',
        [database.workspaces, database.collections, database.widgets, database.sessions, database.devices],
        async () => {
          if (finalSnapshot.workspaces.length) await database.workspaces.bulkPut(finalSnapshot.workspaces);
          if (finalSnapshot.collections.length) await database.collections.bulkPut(finalSnapshot.collections);
          if (finalSnapshot.widgets.length) await database.widgets.bulkPut(finalSnapshot.widgets);
          if (finalSnapshot.sessions.length) await database.sessions.bulkPut(finalSnapshot.sessions);
          if (finalSnapshot.devices.length) await database.devices.bulkPut(finalSnapshot.devices);
        },
      );
    }
  }

  const nextEnvelope: DockyardFullBackupEnvelope = {
    ...localEnv,
    exportedAt: Date.now(),
    workspaces: finalSnapshot.workspaces,
    collections: finalSnapshot.collections,
    widgets: finalSnapshot.widgets,
    sessions: finalSnapshot.sessions,
    devices: finalSnapshot.devices,
  };

  let serialized = JSON.stringify(nextEnvelope, null, 2);
  if (encryptPayload) {
    serialized = await encryptSyncText(serialized, passphrase);
  }

  const pushed = await pushRawToProvider(settings, serialized, database);
  return {
    message: `${pushed.message} · ${stats.collectionsMerged} collections, ${stats.sessionsMerged} sessions, ${stats.devicesMerged} device(s)`,
    stats,
    syncedAt: pushed.syncedAt,
  };
}

export async function linkDeviceWithPairingKey(
  rawKey: string,
  pin: string,
  database: DockyardDB = db,
): Promise<{ message: string; stats: MergeStats; provider: string }> {
  const bundle = await decodePairingKey(rawKey, pin);
  const current = await getSettings(database);

  const nextSync = {
    ...current.sync,
    activeProvider: bundle.provider,
    encryptPayload: bundle.encryptPayload,
    ...(bundle.githubGist
      ? { githubGist: { ...current.sync.githubGist, ...bundle.githubGist, enabled: true } }
      : {}),
    ...(bundle.webdav
      ? { webdav: { ...current.sync.webdav, ...bundle.webdav, enabled: true } }
      : {}),
    ...(bundle.googleDrive
      ? { googleDrive: { ...current.sync.googleDrive, ...bundle.googleDrive, enabled: true } }
      : {}),
  };

  await updateSettings({ sync: nextSync }, database);
  const synced = await syncNowBiDirectional(bundle.e2eePassphrase || '', database);
  return {
    message: `Device linked! ${synced.message}`,
    stats: synced.stats,
    provider: bundle.provider,
  };
}
