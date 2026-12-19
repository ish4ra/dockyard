import { getBrowserApi } from '@/lib/browser-api';
import { APP_VERSION } from '@/lib/version';

export type InstallChannel = 'store' | 'firefox' | 'unpacked';

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  channel: InstallChannel;
  isStoreManaged: boolean;
  releaseUrl: string;
  chromeZipUrl?: string;
  firefoxZipUrl?: string;
  releaseNotes?: string;
  publishedAt?: string;
  checkedAt: number;
  noPublishedRelease?: boolean;
  error?: string;
}

const GITHUB_OWNER = 'ish4ra';
const GITHUB_REPO = 'dockyard';
const LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
export const RELEASES_PAGE_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;

export const MAC_UPDATE_CMD = `curl -fsSL https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/main/scripts/update-dockyard.sh | bash`;
export const MAC_SHORTCUT_CMD = `curl -fsSL https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/main/scripts/update-dockyard.sh | bash -s -- --install-shortcut`;
export const WIN_UPDATE_CMD = `irm https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/main/scripts/update-dockyard.ps1 | iex`;
export const WIN_SHORTCUT_CMD = `& ([scriptblock]::Create((irm https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/main/scripts/update-dockyard.ps1))) -CreateShortcut`;

const CACHE_KEY = 'dockyard_update_check_v1';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string;
}

function parseSemver(raw: string): ParsedSemver {
  const cleaned = raw.trim().replace(/^v/i, '');
  const [core, ...preParts] = cleaned.split('-');
  const [maj = '0', min = '0', pat = '0'] = core.split('.');
  return {
    major: Number.parseInt(maj, 10) || 0,
    minor: Number.parseInt(min, 10) || 0,
    patch: Number.parseInt(pat, 10) || 0,
    prerelease: preParts.join('-'),
  };
}

/**
 * Returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  // Stable release is newer than a prerelease of the same version
  if (!pa.prerelease && pb.prerelease) return 1;
  if (pa.prerelease && !pb.prerelease) return -1;
  if (pa.prerelease !== pb.prerelease) {
    return pa.prerelease > pb.prerelease ? 1 : -1;
  }
  return 0;
}

/**
 * Detects whether the extension is managed by Chrome Web Store / Edge Add-ons,
 * running on Firefox, or loaded unpacked from GitHub / local folder.
 * Uses zero extra browser permissions.
 */
export function detectInstallChannel(): InstallChannel {
  const api = getBrowserApi();
  const manifest = api?.runtime?.getManifest?.() as
    | (Record<string, unknown> & {
        update_url?: string;
        browser_specific_settings?: { gecko?: unknown };
      })
    | undefined;

  if (manifest?.update_url) return 'store';
  if (manifest?.browser_specific_settings?.gecko) return 'firefox';
  return 'unpacked';
}

export function getInstalledVersion(): string {
  const api = getBrowserApi();
  const manifest = api?.runtime?.getManifest?.() as { version?: string } | undefined;
  return manifest?.version || APP_VERSION;
}

async function readCachedCheck(): Promise<UpdateCheckResult | null> {
  try {
    const api = getBrowserApi();
    if (!api?.storage?.local) return null;
    const raw = await api.storage.local.get(CACHE_KEY);
    const cached = raw?.[CACHE_KEY] as UpdateCheckResult | undefined;
    if (!cached || typeof cached.checkedAt !== 'number') return null;
    return cached;
  } catch {
    return null;
  }
}

async function writeCachedCheck(result: UpdateCheckResult): Promise<void> {
  try {
    const api = getBrowserApi();
    if (!api?.storage?.local) return;
    await api.storage.local.set({ [CACHE_KEY]: result });
  } catch {
    // Best-effort cache write
  }
}

interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
}

interface GitHubReleasePayload {
  tag_name?: string;
  html_url?: string;
  body?: string;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

export async function checkForGitHubUpdate(options?: {
  force?: boolean;
}): Promise<UpdateCheckResult> {
  const force = Boolean(options?.force);
  const currentVersion = getInstalledVersion();
  const channel = detectInstallChannel();
  const isStoreManaged = channel === 'store';

  if (!force) {
    const cached = await readCachedCheck();
    if (
      cached &&
      cached.currentVersion === currentVersion &&
      Date.now() - cached.checkedAt < CACHE_TTL_MS
    ) {
      return {
        ...cached,
        channel,
        isStoreManaged,
        hasUpdate: compareSemver(cached.latestVersion, currentVersion) > 0,
      };
    }
  }

  try {
    const res = await fetch(LATEST_RELEASE_API, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
      },
      cache: 'no-store',
    });

    if (res.status === 404) {
      const result: UpdateCheckResult = {
        currentVersion,
        latestVersion: currentVersion,
        hasUpdate: false,
        channel,
        isStoreManaged,
        releaseUrl: RELEASES_PAGE_URL,
        checkedAt: Date.now(),
        noPublishedRelease: true,
      };
      await writeCachedCheck(result);
      return result;
    }

    if (!res.ok) {
      return {
        currentVersion,
        latestVersion: currentVersion,
        hasUpdate: false,
        channel,
        isStoreManaged,
        releaseUrl: RELEASES_PAGE_URL,
        checkedAt: Date.now(),
        error: `GitHub API returned HTTP ${res.status}`,
      };
    }

    const payload = (await res.json()) as GitHubReleasePayload;
    const latestVersion = (payload.tag_name || currentVersion).replace(/^v/i, '');
    const assets = Array.isArray(payload.assets) ? payload.assets : [];
    const chromeZipUrl = assets.find((a) => a.name?.endsWith('-chrome.zip'))?.browser_download_url;
    const firefoxZipUrl = assets.find((a) => a.name?.endsWith('-firefox.zip'))?.browser_download_url;

    const result: UpdateCheckResult = {
      currentVersion,
      latestVersion,
      hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
      channel,
      isStoreManaged,
      releaseUrl: payload.html_url || RELEASES_PAGE_URL,
      chromeZipUrl,
      firefoxZipUrl,
      releaseNotes: payload.body?.slice(0, 600),
      publishedAt: payload.published_at,
      checkedAt: Date.now(),
    };
    await writeCachedCheck(result);
    return result;
  } catch (err) {
    return {
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      channel,
      isStoreManaged,
      releaseUrl: RELEASES_PAGE_URL,
      checkedAt: Date.now(),
      error: err instanceof Error ? err.message : 'Unable to reach GitHub Releases',
    };
  }
}
