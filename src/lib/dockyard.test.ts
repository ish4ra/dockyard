import 'fake-indexeddb/auto';
import { describe, expect, it, beforeEach } from 'vitest';
import { DockyardDB, ensureSeedData, getSettings } from '@/lib/db';
import { STYLES, THEMES } from '@/lib/themes';
import {
  buildSavedSession,
  convertSessionToCollection,
  isValidSessionObject,
  saveSessionValidated,
} from '@/lib/sessions';
import {
  exportBookmarksToNetscapeHtml,
  exportFullBackupToJson,
  exportSessionToMarkdown,
  exportSessionsToJson,
  importJsonPayload,
  importNetscapeBookmarksHtml,
} from '@/lib/import-export';
import { decryptSyncText, encryptSyncText, isEncryptedSyncPayload } from '@/lib/sync/crypto';

describe('Dockyard Core Engine', () => {
  let testDb: DockyardDB;

  beforeEach(async () => {
    testDb = new DockyardDB(`DockyardTest_${Date.now()}_${Math.random().toString(36).slice(2)}`);
    await ensureSeedData(testDb);
  });

  it('uses T1 Midnight Harbor + S1 Glass Deck + Startpage + Dark as defaults and ships all 5 themes & 4 styles', async () => {
    const settings = await getSettings(testDb);
    expect(settings.themeId).toBe('harbor');
    expect(settings.styleId).toBe('glass');
    expect(settings.colorScheme).toBe('dark');
    expect(settings.layoutMode).toBe('startpage');
    expect(Object.keys(THEMES)).toHaveLength(5);
    expect(Object.keys(STYLES)).toHaveLength(4);
  });

  it('validates sessions and rejects corrupt/null payloads', () => {
    expect(isValidSessionObject(null)).toBe(false);
    expect(isValidSessionObject({})).toBe(false);
    expect(isValidSessionObject({ id: 'x', name: 'empty', windows: [] })).toBe(false);
  });

  it('builds, persists with checksum, exports, and re-imports sessions cleanly', async () => {
    const built = await buildSavedSession({
      name: 'Research Sprint',
      kind: 'manual',
      tags: ['dev', 'mv3'],
      windows: [
        {
          tabGroups: [{ id: 7, title: 'Docs', color: 'blue', collapsed: false }],
          tabs: [
            { title: 'WXT', url: 'https://wxt.dev', pinned: true, index: 0 },
            { title: 'MDN', url: 'https://developer.mozilla.org', pinned: false, groupId: 7, index: 1 },
          ],
        },
      ],
    });
    expect(built).not.toBeNull();
    await saveSessionValidated(built!, testDb);

    // Export single session JSON & Markdown
    const exportedJson = exportSessionsToJson([built!]);
    const exportedMd = exportSessionToMarkdown(built!);
    expect(exportedMd).toContain('# Research Sprint');
    expect(exportedMd).toContain('[MDN](https://developer.mozilla.org)');

    // Re-import into a fresh database
    const freshDb = new DockyardDB(`DockyardReimport_${Date.now()}`);
    await ensureSeedData(freshDb);
    const res1 = await importJsonPayload(exportedJson, { conflictStrategy: 'merge' }, freshDb);
    expect(res1.detectedFormat).toBe('dockyard-session');
    expect(res1.sessionsImported).toBe(1);
    expect(res1.sessionsSkipped).toBe(0);

    // Importing again with merge skips exact duplicate
    const res2 = await importJsonPayload(exportedJson, { conflictStrategy: 'merge' }, freshDb);
    expect(res2.sessionsImported).toBe(0);
    expect(res2.sessionsSkipped).toBe(1);

    // Convert session to bookmark collection preserving tab group name
    const col = await convertSessionToCollection(built!.id, 'ws_home', freshDb);
    expect(col).not.toBeNull();
    expect(col!.items).toHaveLength(2);
    expect(col!.items[1].groupName).toBe('Docs');
  });

  it('imports Toby JSON and Tab Session Manager (TSM) JSON formats', async () => {
    const tobyPayload = JSON.stringify({
      version: 3,
      lists: [
        {
          title: 'Design Inspo',
          cards: [
            { title: 'Linear', url: 'https://linear.app', customDescription: 'UI reference' },
            { title: 'Raycast', url: 'https://raycast.com' },
          ],
        },
      ],
    });
    const tobyRes = await importJsonPayload(tobyPayload, { targetWorkspaceId: 'ws_home' }, testDb);
    expect(tobyRes.detectedFormat).toBe('toby-json');
    expect(tobyRes.collectionsImported).toBe(1);
    expect(tobyRes.bookmarksImported).toBe(2);

    const tsmPayload = JSON.stringify([
      {
        id: 'abc123',
        name: 'Old Firefox Session',
        date: 1700000000000,
        tag: ['firefox'],
        windows: {
          '1': {
            '10': { title: 'Mozilla', url: 'https://www.mozilla.org', index: 0, pinned: false },
            '11': { title: 'GitHub', url: 'https://github.com', index: 1, pinned: true },
          },
        },
      },
    ]);
    const tsmRes = await importJsonPayload(tsmPayload, {}, testDb);
    expect(tsmRes.detectedFormat).toBe('tsm-json');
    expect(tsmRes.sessionsImported).toBe(1);
  });

  it('exports and re-imports Netscape Bookmarks HTML and full Dockyard backups', async () => {
    const html = await exportBookmarksToNetscapeHtml(testDb);
    expect(html).toContain('<!DOCTYPE NETSCAPE-Bookmark-file-1>');
    expect(html).toContain('https://github.com');

    const freshDb = new DockyardDB(`DockyardHtml_${Date.now()}`);
    await ensureSeedData(freshDb);
    const htmlSummary = await importNetscapeBookmarksHtml(html, 'ws_research', freshDb);
    expect(htmlSummary.bookmarksImported).toBeGreaterThan(5);

    const fullBackup = await exportFullBackupToJson(testDb);
    const parsedBackup = JSON.parse(fullBackup);
    expect(parsedBackup.format).toBe('dockyard-backup');
    expect(parsedBackup.settings.sync.githubGist.token).toBe('');
    expect(parsedBackup.settings.sync.webdav.password).toBe('');
  });

  it('encrypts and decrypts sync payloads with AES-GCM-256 and rejects wrong passphrases', async () => {
    const secret = JSON.stringify({ hello: 'dockyard-vault', tabs: 42 });
    const encrypted = await encryptSyncText(secret, 'my-strong-passphrase');
    expect(isEncryptedSyncPayload(encrypted)).toBe(true);
    expect(encrypted).not.toContain('dockyard-vault');

    const decrypted = await decryptSyncText(encrypted, 'my-strong-passphrase');
    expect(decrypted).toBe(secret);

    await expect(decryptSyncText(encrypted, 'wrong-passphrase')).rejects.toThrow();
  });
});
