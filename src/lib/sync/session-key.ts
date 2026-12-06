import { getBrowserApi } from '@/lib/browser-api';

const SESSION_PASSPHRASE_KEY = 'dockyard_e2ee_session_passphrase';

interface StorageAreaLike {
  get: (keys: string | string[]) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
  remove: (keys: string | string[]) => Promise<void>;
}

function getSessionStorageArea(): StorageAreaLike | null {
  const api = getBrowserApi() as
    | (ReturnType<typeof getBrowserApi> & { storage?: { session?: StorageAreaLike } })
    | null;
  return api?.storage?.session ?? null;
}

export function hasSessionStorageSupport(): boolean {
  return getSessionStorageArea() !== null;
}

/**
 * Stores the E2EE passphrase strictly in RAM-only MV3 storage.session
 * (automatically cleared when the browser exits, never written to disk).
 */
export async function setSessionPassphrase(passphrase: string): Promise<boolean> {
  const area = getSessionStorageArea();
  if (!area) return false;
  const clean = passphrase.trim();
  if (!clean) {
    await area.remove(SESSION_PASSPHRASE_KEY);
    return true;
  }
  await area.set({ [SESSION_PASSPHRASE_KEY]: clean });
  return true;
}

export async function getSessionPassphrase(): Promise<string> {
  const area = getSessionStorageArea();
  if (!area) return '';
  try {
    const res = await area.get(SESSION_PASSPHRASE_KEY);
    return typeof res?.[SESSION_PASSPHRASE_KEY] === 'string'
      ? (res[SESSION_PASSPHRASE_KEY] as string)
      : '';
  } catch {
    return '';
  }
}

export async function clearSessionPassphrase(): Promise<void> {
  const area = getSessionStorageArea();
  if (!area) return;
  try {
    await area.remove(SESSION_PASSPHRASE_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
}
