import QRCode from 'qrcode';
import { decryptSyncText, encryptSyncText } from '@/lib/sync/crypto';
import type { DockyardSettings, SyncProviderId } from '@/types/schema';

const PAIRING_PREFIX = 'DY1:';

export interface PairingBundle {
  v: 1;
  provider: SyncProviderId;
  encryptPayload: boolean;
  e2eePassphrase?: string;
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
    clientId: string;
    accessToken: string;
    fileId: string;
    filename: string;
  };
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url: string): string {
  let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export async function createPairingKey(
  settings: DockyardSettings,
  pin: string,
  e2eePassphrase?: string,
): Promise<string> {
  const cleanPin = pin.trim();
  if (cleanPin.length < 4) {
    throw new Error('Pairing PIN must be at least 4 characters (6 digits recommended).');
  }

  const provider = settings.sync.activeProvider;
  if (provider === 'none') {
    throw new Error('Configure GitHub Gist, WebDAV, or Google Drive before creating a Sync Key.');
  }

  const bundle: PairingBundle = {
    v: 1,
    provider,
    encryptPayload: settings.sync.encryptPayload,
    ...(e2eePassphrase?.trim() ? { e2eePassphrase: e2eePassphrase.trim() } : {}),
  };

  if (provider === 'github-gist') {
    if (!settings.sync.githubGist.token.trim()) {
      throw new Error('GitHub token is missing.');
    }
    bundle.githubGist = {
      token: settings.sync.githubGist.token.trim(),
      gistId: settings.sync.githubGist.gistId.trim(),
      filename: settings.sync.githubGist.filename.trim() || 'dockyard-sync.json',
    };
  } else if (provider === 'webdav') {
    if (!settings.sync.webdav.url.trim()) {
      throw new Error('WebDAV server URL is missing.');
    }
    bundle.webdav = {
      url: settings.sync.webdav.url.trim(),
      username: settings.sync.webdav.username,
      password: settings.sync.webdav.password,
      remotePath: settings.sync.webdav.remotePath || '/dockyard/dockyard-sync.json',
    };
  } else if (provider === 'google-drive') {
    bundle.googleDrive = {
      clientId: settings.sync.googleDrive.clientId.trim(),
      accessToken: settings.sync.googleDrive.accessToken.trim(),
      fileId: settings.sync.googleDrive.fileId.trim(),
      filename: settings.sync.googleDrive.filename.trim() || 'dockyard-sync.json',
    };
  }

  const encrypted = await encryptSyncText(JSON.stringify(bundle), cleanPin);
  return `${PAIRING_PREFIX}${toBase64Url(encrypted)}`;
}

export async function decodePairingKey(rawKey: string, pin: string): Promise<PairingBundle> {
  const trimmed = rawKey.trim();
  if (!trimmed.startsWith(PAIRING_PREFIX)) {
    throw new Error('Invalid Dockyard Sync Key (must start with "DY1:").');
  }
  const cleanPin = pin.trim();
  if (!cleanPin) {
    throw new Error('Enter the Pairing PIN to unlock this Sync Key.');
  }

  let encryptedJson: string;
  try {
    encryptedJson = fromBase64Url(trimmed.slice(PAIRING_PREFIX.length));
  } catch {
    throw new Error('Malformed Sync Key encoding.');
  }

  const plaintext = await decryptSyncText(encryptedJson, cleanPin);
  const parsed = JSON.parse(plaintext) as Partial<PairingBundle>;

  if (parsed.v !== 1 || !parsed.provider || parsed.provider === 'none') {
    throw new Error('Unsupported or incomplete Dockyard Sync Key.');
  }

  return parsed as PairingBundle;
}

export async function renderPairingQrDataUrl(pairingKey: string): Promise<string> {
  return QRCode.toDataURL(pairingKey, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 240,
    color: {
      dark: '#070C17',
      light: '#F8FAFC',
    },
  });
}
