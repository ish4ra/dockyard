export interface EncryptedPayloadEnvelope {
  format: 'dockyard-encrypted';
  version: 1;
  alg: 'AES-GCM-256';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

const PBKDF2_ITERATIONS = 120_000;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptSyncText(plaintext: string, passphrase: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS);
  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plaintext),
  );
  const envelope: EncryptedPayloadEnvelope = {
    format: 'dockyard-encrypted',
    version: 1,
    alg: 'AES-GCM-256',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(cipherBuffer)),
  };
  return JSON.stringify(envelope, null, 2);
}

export async function decryptSyncText(rawText: string, passphrase: string): Promise<string> {
  const parsed = JSON.parse(rawText) as Partial<EncryptedPayloadEnvelope>;
  if (parsed.format !== 'dockyard-encrypted') {
    return rawText;
  }
  if (!passphrase) {
    throw new Error('This remote sync payload is encrypted. Please enter your sync passphrase.');
  }
  const salt = fromBase64(parsed.salt || '');
  const iv = fromBase64(parsed.iv || '');
  const ciphertext = fromBase64(parsed.ciphertext || '');
  const key = await deriveAesKey(passphrase, salt, parsed.iterations || PBKDF2_ITERATIONS);
  try {
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource,
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    throw new Error('Failed to decrypt sync payload — check your sync passphrase.');
  }
}

export function isEncryptedSyncPayload(rawText: string): boolean {
  try {
    const parsed = JSON.parse(rawText) as { format?: string };
    return parsed?.format === 'dockyard-encrypted';
  } catch {
    return false;
  }
}
