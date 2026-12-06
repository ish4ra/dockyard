import type { GitHubGistSyncConfig } from '@/types/schema';

const GITHUB_API = 'https://api.github.com';

function buildHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

export async function testGitHubGistConnection(
  config: GitHubGistSyncConfig,
): Promise<{ ok: boolean; user?: string; gistFound?: boolean; message: string }> {
  if (!config.token.trim()) {
    return { ok: false, message: 'GitHub Personal Access Token (gist scope) is required.' };
  }

  const userRes = await fetch(`${GITHUB_API}/user`, { headers: buildHeaders(config.token) });
  if (!userRes.ok) {
    return { ok: false, message: `GitHub auth failed (HTTP ${userRes.status}). Check your token.` };
  }
  const userJson = (await userRes.json()) as { login?: string };

  if (config.gistId.trim()) {
    const gistRes = await fetch(`${GITHUB_API}/gists/${encodeURIComponent(config.gistId.trim())}`, {
      headers: buildHeaders(config.token),
    });
    if (!gistRes.ok) {
      return {
        ok: false,
        user: userJson.login,
        gistFound: false,
        message: `Signed in as ${userJson.login}, but Gist "${config.gistId}" was not found (HTTP ${gistRes.status}).`,
      };
    }
    return {
      ok: true,
      user: userJson.login,
      gistFound: true,
      message: `Connected as @${userJson.login} · Gist verified.`,
    };
  }

  return {
    ok: true,
    user: userJson.login,
    gistFound: false,
    message: `Connected as @${userJson.login}. First Push will create a new Private Gist automatically.`,
  };
}

export async function pushToGitHubGist(
  config: GitHubGistSyncConfig,
  payloadJson: string,
): Promise<{ gistId: string; etag?: string; syncedAt: number }> {
  if (!config.token.trim()) {
    throw new Error('GitHub token is missing.');
  }

  const filename = config.filename.trim() || 'dockyard-sync.json';
  const headers = buildHeaders(config.token);

  if (!config.gistId.trim()) {
    // Create a brand new private Gist
    const res = await fetch(`${GITHUB_API}/gists`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        description: 'Dockyard Bookmarks & Sessions Sync Vault (Private)',
        public: false,
        files: {
          [filename]: { content: payloadJson },
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Failed to create Private Gist (HTTP ${res.status}). Ensure token has "gist" scope.`);
    }
    const created = (await res.json()) as { id: string };
    return {
      gistId: created.id,
      etag: res.headers.get('etag') || undefined,
      syncedAt: Date.now(),
    };
  }

  // Update existing Private Gist
  const res = await fetch(`${GITHUB_API}/gists/${encodeURIComponent(config.gistId.trim())}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      files: {
        [filename]: { content: payloadJson },
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Failed to update Gist "${config.gistId}" (HTTP ${res.status}).`);
  }
  return {
    gistId: config.gistId.trim(),
    etag: res.headers.get('etag') || undefined,
    syncedAt: Date.now(),
  };
}

export async function pullFromGitHubGist(
  config: GitHubGistSyncConfig,
): Promise<{ payload: string; etag?: string }> {
  if (!config.token.trim() || !config.gistId.trim()) {
    throw new Error('Both GitHub Token and Gist ID are required to pull.');
  }

  const filename = config.filename.trim() || 'dockyard-sync.json';
  const res = await fetch(`${GITHUB_API}/gists/${encodeURIComponent(config.gistId.trim())}`, {
    method: 'GET',
    headers: buildHeaders(config.token),
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch Gist (HTTP ${res.status}).`);
  }

  const gist = (await res.json()) as {
    files?: Record<string, { content?: string; truncated?: boolean; raw_url?: string }>;
  };

  const file = gist.files?.[filename] ?? Object.values(gist.files ?? {})[0];
  if (!file) {
    throw new Error(`No sync file "${filename}" found in Gist.`);
  }

  let content = file.content ?? '';
  if (file.truncated && file.raw_url) {
    const rawRes = await fetch(file.raw_url);
    if (!rawRes.ok) throw new Error('Failed to download full Gist raw content.');
    content = await rawRes.text();
  }

  return {
    payload: content,
    etag: res.headers.get('etag') || undefined,
  };
}
