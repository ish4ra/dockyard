import { getBrowserApi } from '@/lib/browser-api';
import type { GoogleDriveSyncConfig } from '@/types/schema';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';

function authHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token.trim()}`,
  };
}

export async function authorizeGoogleDriveOAuth(clientId: string): Promise<string> {
  const api = getBrowserApi();
  if (!api?.identity?.launchWebAuthFlow || !api.identity.getRedirectURL) {
    throw new Error(
      'Browser Identity API is unavailable. Ensure optional "identity" permission is granted or paste an OAuth token.',
    );
  }
  if (!clientId.trim()) {
    throw new Error('Enter your Google OAuth Web Client ID first.');
  }

  const redirectUri = api.identity.getRedirectURL();
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId.trim());
  authUrl.searchParams.set('response_type', 'token');
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('scope', 'https://www.googleapis.com/auth/drive.appdata');
  authUrl.searchParams.set('prompt', 'consent');

  const responseUrl = await api.identity.launchWebAuthFlow({
    url: authUrl.toString(),
    interactive: true,
  });

  if (!responseUrl) {
    throw new Error('Google sign-in was canceled.');
  }

  const hash = new URL(responseUrl).hash.replace(/^#/, '');
  const params = new URLSearchParams(hash);
  const accessToken = params.get('access_token');
  if (!accessToken) {
    throw new Error('No access_token returned from Google OAuth.');
  }
  return accessToken;
}

async function findExistingAppDataFileId(
  token: string,
  filename: string,
): Promise<string | null> {
  const q = encodeURIComponent(`name='${filename.replace(/'/g, "\\'")}' and trashed=false`);
  const res = await fetch(
    `${DRIVE_API}/files?spaces=appDataFolder&fields=files(id,name,modifiedTime)&q=${q}`,
    { headers: authHeaders(token) },
  );
  if (!res.ok) return null;
  const json = (await res.json()) as { files?: Array<{ id: string }> };
  return json.files?.[0]?.id ?? null;
}

export async function testGoogleDriveConnection(
  config: GoogleDriveSyncConfig,
): Promise<{ ok: boolean; fileId?: string; message: string }> {
  if (!config.accessToken.trim()) {
    return {
      ok: false,
      message: 'Google Drive OAuth Access Token is missing. Click "Connect Google Drive" or paste a token.',
    };
  }

  const filename = config.filename.trim() || 'dockyard-sync.json';
  const res = await fetch(
    `${DRIVE_API}/files?spaces=appDataFolder&pageSize=5&fields=files(id,name,modifiedTime)`,
    { headers: authHeaders(config.accessToken) },
  );

  if (res.status === 401) {
    return { ok: false, message: 'Google token expired or invalid (HTTP 401). Please re-authorize.' };
  }
  if (!res.ok) {
    return { ok: false, message: `Google Drive API error (HTTP ${res.status}).` };
  }

  const json = (await res.json()) as { files?: Array<{ id: string; name: string }> };
  const existing = json.files?.find((f) => f.name === filename);
  return {
    ok: true,
    fileId: existing?.id,
    message: existing
      ? `Connected to Google Drive AppData · Found existing "${filename}".`
      : `Connected to Google Drive AppData · First Sync will create "${filename}" automatically.`,
  };
}

export async function pushToGoogleDrive(
  config: GoogleDriveSyncConfig,
  payloadJson: string,
): Promise<{ fileId: string; syncedAt: number }> {
  if (!config.accessToken.trim()) {
    throw new Error('Google Drive access token is missing.');
  }

  const filename = config.filename.trim() || 'dockyard-sync.json';
  let fileId = config.fileId.trim() || (await findExistingAppDataFileId(config.accessToken, filename)) || '';

  if (fileId) {
    const res = await fetch(`${DRIVE_UPLOAD_API}/files/${encodeURIComponent(fileId)}?uploadType=media`, {
      method: 'PATCH',
      headers: {
        ...authHeaders(config.accessToken),
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: payloadJson,
    });
    if (!res.ok) {
      throw new Error(`Google Drive update failed (HTTP ${res.status}). Token may need re-authorization.`);
    }
    return { fileId, syncedAt: Date.now() };
  }

  // Create new hidden file inside appDataFolder via multipart upload
  const boundary = 'dockyard_drive_boundary_7f9a';
  const metadata = JSON.stringify({
    name: filename,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  });
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    payloadJson,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(`${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id`, {
    method: 'POST',
    headers: {
      ...authHeaders(config.accessToken),
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (!res.ok) {
    throw new Error(`Google Drive file creation failed (HTTP ${res.status}).`);
  }

  const created = (await res.json()) as { id: string };
  return { fileId: created.id, syncedAt: Date.now() };
}

export async function pullFromGoogleDrive(
  config: GoogleDriveSyncConfig,
): Promise<{ payload: string; fileId: string }> {
  if (!config.accessToken.trim()) {
    throw new Error('Google Drive access token is missing.');
  }

  const filename = config.filename.trim() || 'dockyard-sync.json';
  const fileId = config.fileId.trim() || (await findExistingAppDataFileId(config.accessToken, filename)) || '';

  if (!fileId) {
    throw new Error(`No "${filename}" found in Google Drive AppData yet. Push from a device first.`);
  }

  const res = await fetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`, {
    method: 'GET',
    headers: authHeaders(config.accessToken),
  });

  if (!res.ok) {
    throw new Error(`Google Drive download failed (HTTP ${res.status}).`);
  }

  return { payload: await res.text(), fileId };
}
