import type { WebDAVSyncConfig } from '@/types/schema';

function joinWebDavUrl(baseUrl: string, remotePath: string): string {
  const cleanBase = baseUrl.trim().replace(/\/+$/, '');
  const cleanPath = remotePath.trim().replace(/^\/+/, '');
  return `${cleanBase}/${cleanPath}`;
}

function buildAuthHeader(username: string, password: string): Record<string, string> {
  if (!username && !password) return {};
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const encoded = btoa(binary);
  return { Authorization: `Basic ${encoded}` };
}

function getParentDirectoryUrl(fullUrl: string): string | null {
  try {
    const u = new URL(fullUrl);
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length <= 1) return null;
    parts.pop();
    u.pathname = `/${parts.join('/')}/`;
    return u.toString();
  } catch {
    return null;
  }
}

export async function testWebDAVConnection(
  config: WebDAVSyncConfig,
): Promise<{ ok: boolean; message: string }> {
  if (!config.url.trim()) {
    return { ok: false, message: 'WebDAV server URL is required (e.g. https://cloud.example.com/remote.php/dav/files/user).' };
  }

  const headers: Record<string, string> = {
    ...buildAuthHeader(config.username, config.password),
    Depth: '0',
  };

  try {
    const res = await fetch(config.url.trim(), {
      method: 'PROPFIND',
      headers,
    });
    if (res.status === 207 || res.ok) {
      return { ok: true, message: `WebDAV server responded cleanly (HTTP ${res.status}).` };
    }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, message: `Authentication failed (HTTP ${res.status}). Check username & app password.` };
    }
    return { ok: false, message: `Unexpected WebDAV status: HTTP ${res.status}.` };
  } catch (err) {
    return {
      ok: false,
      message: `WebDAV network error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export async function pushToWebDAV(
  config: WebDAVSyncConfig,
  payloadJson: string,
): Promise<{ syncedAt: number }> {
  if (!config.url.trim()) {
    throw new Error('WebDAV server URL is required.');
  }

  const fileUrl = joinWebDavUrl(config.url, config.remotePath || '/dockyard/dockyard-sync.json');
  const authHeaders = buildAuthHeader(config.username, config.password);

  // Best-effort MKCOL on parent directory (ignore 405 Method Not Allowed if already exists)
  const parentUrl = getParentDirectoryUrl(fileUrl);
  if (parentUrl) {
    await fetch(parentUrl, {
      method: 'MKCOL',
      headers: authHeaders,
    }).catch(() => {});
  }

  const res = await fetch(fileUrl, {
    method: 'PUT',
    headers: {
      ...authHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    },
    body: payloadJson,
  });

  if (!res.ok && res.status !== 201 && res.status !== 204) {
    throw new Error(`WebDAV upload failed (HTTP ${res.status}). Verify path & write permissions.`);
  }

  return { syncedAt: Date.now() };
}

export async function pullFromWebDAV(config: WebDAVSyncConfig): Promise<{ payload: string }> {
  if (!config.url.trim()) {
    throw new Error('WebDAV server URL is required.');
  }

  const fileUrl = joinWebDavUrl(config.url, config.remotePath || '/dockyard/dockyard-sync.json');
  const res = await fetch(fileUrl, {
    method: 'GET',
    headers: {
      ...buildAuthHeader(config.username, config.password),
      Accept: 'application/json, text/plain, */*',
    },
  });

  if (res.status === 404) {
    throw new Error('No remote Dockyard sync file found yet at that WebDAV path. Push first.');
  }
  if (!res.ok) {
    throw new Error(`WebDAV download failed (HTTP ${res.status}).`);
  }

  return { payload: await res.text() };
}
