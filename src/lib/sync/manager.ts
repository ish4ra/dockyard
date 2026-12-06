import { db, type DockyardDB, getSettings, updateSettings } from '@/lib/db';
import { requestOriginHostPermission } from '@/lib/browser-api';
import { exportFullBackupToJson, importJsonPayload, type ImportSummary } from '@/lib/import-export';
import { decryptSyncText, encryptSyncText } from '@/lib/sync/crypto';
import {
  pullFromGitHubGist,
  pushToGitHubGist,
  testGitHubGistConnection,
} from '@/lib/sync/github-gist';
import { pullFromWebDAV, pushToWebDAV, testWebDAVConnection } from '@/lib/sync/webdav';

export async function testActiveSyncProvider(database: DockyardDB = db): Promise<{
  ok: boolean;
  message: string;
}> {
  const settings = await getSettings(database);
  const { activeProvider, githubGist, webdav } = settings.sync;

  if (activeProvider === 'github-gist') {
    const granted = await requestOriginHostPermission('https://api.github.com/');
    if (!granted) return { ok: false, message: 'Host permission for api.github.com was denied.' };
    return testGitHubGistConnection(githubGist);
  }

  if (activeProvider === 'webdav') {
    if (!webdav.url.trim()) return { ok: false, message: 'Enter your WebDAV server URL first.' };
    const granted = await requestOriginHostPermission(webdav.url.trim());
    if (!granted) return { ok: false, message: 'Host permission for your WebDAV origin was denied.' };
    return testWebDAVConnection(webdav);
  }

  return { ok: false, message: 'No sync provider selected. Choose GitHub Gist or WebDAV.' };
}

export async function pushSyncNow(
  passphrase = '',
  database: DockyardDB = db,
): Promise<{ message: string; syncedAt: number }> {
  const settings = await getSettings(database);
  const { activeProvider, encryptPayload, githubGist, webdav } = settings.sync;

  if (activeProvider === 'none') {
    throw new Error('Select GitHub Gist or WebDAV in Sync Settings first.');
  }

  let payload = await exportFullBackupToJson(database);
  if (encryptPayload) {
    if (!passphrase.trim()) {
      throw new Error('Encryption is enabled — enter your sync passphrase before pushing.');
    }
    payload = await encryptSyncText(payload, passphrase);
  }

  if (activeProvider === 'github-gist') {
    const granted = await requestOriginHostPermission('https://api.github.com/');
    if (!granted) throw new Error('Permission for api.github.com was not granted.');

    const res = await pushToGitHubGist(githubGist, payload);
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
      message: `Pushed to Private GitHub Gist (${res.gistId.slice(0, 8)}…)`,
      syncedAt: res.syncedAt,
    };
  }

  // WebDAV
  const granted = await requestOriginHostPermission(webdav.url.trim());
  if (!granted) throw new Error('Host permission for your WebDAV server was not granted.');

  const res = await pushToWebDAV(webdav, payload);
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
    message: `Pushed to WebDAV (${webdav.remotePath || '/dockyard/dockyard-sync.json'})`,
    syncedAt: res.syncedAt,
  };
}

export async function pullSyncNow(
  options: { passphrase?: string; conflictStrategy?: 'merge' | 'replace' } = {},
  database: DockyardDB = db,
): Promise<{ summary: ImportSummary; syncedAt: number }> {
  const settings = await getSettings(database);
  const { activeProvider, githubGist, webdav } = settings.sync;

  if (activeProvider === 'none') {
    throw new Error('Select GitHub Gist or WebDAV in Sync Settings first.');
  }

  let rawPayload = '';

  if (activeProvider === 'github-gist') {
    const granted = await requestOriginHostPermission('https://api.github.com/');
    if (!granted) throw new Error('Permission for api.github.com was not granted.');
    const res = await pullFromGitHubGist(githubGist);
    rawPayload = res.payload;
  } else {
    const granted = await requestOriginHostPermission(webdav.url.trim());
    if (!granted) throw new Error('Host permission for your WebDAV server was not granted.');
    const res = await pullFromWebDAV(webdav);
    rawPayload = res.payload;
  }

  const decrypted = await decryptSyncText(rawPayload, options.passphrase || '');
  const summary = await importJsonPayload(
    decrypted,
    { conflictStrategy: options.conflictStrategy ?? 'merge' },
    database,
  );

  const syncedAt = Date.now();
  await updateSettings(
    {
      sync: {
        ...settings.sync,
        ...(activeProvider === 'github-gist'
          ? { githubGist: { ...githubGist, lastSyncedAt: syncedAt } }
          : { webdav: { ...webdav, lastSyncedAt: syncedAt } }),
      },
    },
    database,
  );

  return { summary, syncedAt };
}
