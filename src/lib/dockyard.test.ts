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

  it('merges cross-device snapshots with deletedAt tombstones and union-merges bookmarks inside the same collection', async () => {
    const { mergeDockyardSnapshots } = await import('@/lib/sync/merge');
    const t0 = 1_700_000_000_000;
    const t1 = t0 + 10_000;
    const t2 = t0 + 20_000;

    const { merged, stats } = mergeDockyardSnapshots(
      {
        workspaces: [{ id: 'ws1', name: 'Home', icon: 'Compass', order: 0, columns: 3, createdAt: t0, updatedAt: t0 }],
        collections: [
          {
            id: 'c1',
            workspaceId: 'ws1',
            title: 'Dev',
            color: '#38BDF8',
            order: 0,
            displayLayout: 'list',
            iconSize: 'sm',
            tags: [],
            createdAt: t0,
            updatedAt: t1,
            items: [
              { id: 'b1', title: 'Old Deleted', url: 'https://old.test', tags: [], createdAt: t0, updatedAt: t2, deletedAt: t2 },
              { id: 'b2', title: 'Mac Link', url: 'https://mac.test', tags: [], createdAt: t1, updatedAt: t1 },
            ],
          },
        ],
        widgets: [],
        sessions: [],
        devices: [
          {
            deviceId: 'dev_mac',
            deviceName: 'M1 Mac · Firefox',
            browser: 'firefox',
            tabCount: 1,
            windowCount: 1,
            windows: [{ tabGroups: [], tabs: [{ title: 'MDN', url: 'https://developer.mozilla.org', pinned: false, index: 0 }] }],
            updatedAt: Date.now(),
          },
        ],
      },
      {
        workspaces: [{ id: 'ws1', name: 'Home', icon: 'Compass', order: 0, columns: 3, createdAt: t0, updatedAt: t0 }],
        collections: [
          {
            id: 'c1',
            workspaceId: 'ws1',
            title: 'Dev',
            color: '#38BDF8',
            order: 0,
            displayLayout: 'list',
            iconSize: 'sm',
            tags: [],
            createdAt: t0,
            updatedAt: t1,
            items: [
              { id: 'b1', title: 'Old Deleted', url: 'https://old.test', tags: [], createdAt: t0, updatedAt: t0 },
              { id: 'b3', title: 'Windows Link', url: 'https://win.test', tags: [], createdAt: t1, updatedAt: t1 },
            ],
          },
        ],
        widgets: [],
        sessions: [],
        devices: [
          {
            deviceId: 'dev_win',
            deviceName: 'Windows PC · Chrome',
            browser: 'chrome',
            tabCount: 1,
            windowCount: 1,
            windows: [{ tabGroups: [], tabs: [{ title: 'GitHub', url: 'https://github.com', pinned: false, index: 0 }] }],
            updatedAt: Date.now(),
          },
        ],
      },
    );

    const col = merged.collections.find((c) => c.id === 'c1')!;
    const activeItems = col.items.filter((i) => !i.deletedAt);
    expect(activeItems.map((i) => i.id).sort()).toEqual(['b2', 'b3']);
    expect(col.items.find((i) => i.id === 'b1')?.deletedAt).toBe(t2);
    expect(stats.devicesMerged).toBe(2);
  });

  it('generates and decrypts PIN-protected DY1 pairing keys and QR codes cleanly', async () => {
    const { createPairingKey, decodePairingKey, renderPairingQrDataUrl } = await import('@/lib/sync/pairing');
    const settings = await getSettings(testDb);
    settings.sync.activeProvider = 'github-gist';
    settings.sync.githubGist.token = 'ghp_test_token_12345';
    settings.sync.githubGist.gistId = 'gist_abc987';
    settings.sync.encryptPayload = true;

    const pairingKey = await createPairingKey(settings, '482910', 'vault-master-pass');
    expect(pairingKey.startsWith('DY1:')).toBe(true);

    const decoded = await decodePairingKey(pairingKey, '482910');
    expect(decoded.provider).toBe('github-gist');
    expect(decoded.githubGist?.token).toBe('ghp_test_token_12345');
    expect(decoded.githubGist?.gistId).toBe('gist_abc987');
    expect(decoded.e2eePassphrase).toBe('vault-master-pass');

    await expect(decodePairingKey(pairingKey, '000000')).rejects.toThrow();

    const qr = await renderPairingQrDataUrl(pairingKey);
    expect(qr.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('reorders bookmarks within a collection and moves bookmarks across collections with tombstones', async () => {
    const { moveBookmarkInDb, reorderCollectionsInDb } = await import('@/lib/dnd');
    const cols = (await testDb.collections.where('workspaceId').equals('ws_home').toArray())
      .filter((c) => !c.deletedAt)
      .sort((a, b) => a.order - b.order);
    expect(cols.length).toBeGreaterThanOrEqual(2);

    const [colA, colB] = cols;
    const origIds = colA.items.filter((i) => !i.deletedAt).map((i) => i.id);
    expect(origIds.length).toBeGreaterThanOrEqual(2);

    // Same-collection reorder: move last active item before first
    const lastId = origIds[origIds.length - 1];
    const firstId = origIds[0];
    const reordered = await moveBookmarkInDb(colA.id, lastId, colA.id, firstId, testDb);
    expect(reordered).toBe(true);

    const updatedA = (await testDb.collections.get(colA.id))!;
    const activeAfterReorder = updatedA.items.filter((i) => !i.deletedAt).map((i) => i.id);
    expect(activeAfterReorder[0]).toBe(lastId);

    // Cross-collection move: move first active item from colA to colB
    const movedTitle = updatedA.items.find((i) => i.id === lastId)!.title;
    const movedAcross = await moveBookmarkInDb(colA.id, lastId, colB.id, undefined, testDb);
    expect(movedAcross).toBe(true);

    const afterMoveA = (await testDb.collections.get(colA.id))!;
    const afterMoveB = (await testDb.collections.get(colB.id))!;
    // Source item is tombstoned (not hard deleted)
    expect(afterMoveA.items.find((i) => i.id === lastId)?.deletedAt).toBeDefined();
    // Target collection received the moved bookmark
    expect(afterMoveB.items.some((i) => !i.deletedAt && i.title === movedTitle)).toBe(true);

    // Reorder collections inside ws_home: swap colB before colA
    const swapped = await reorderCollectionsInDb('ws_home', colB.id, colA.id, testDb);
    expect(swapped).toBe(true);
    const orderedCols = (await testDb.collections.where('workspaceId').equals('ws_home').toArray())
      .filter((c) => !c.deletedAt)
      .sort((a, b) => a.order - b.order);
    expect(orderedCols[0].id).toBe(colB.id);
    expect(orderedCols[1].id).toBe(colA.id);
  });

  it('rejects unsafe or browser-internal URL schemes in isRestorableUrl, normalizeUrl, and sanitizeWallpaperUrl', async () => {
    const { isRestorableUrl, normalizeUrl, sanitizeWallpaperUrl } = await import('@/lib/browser-api');

    expect(isRestorableUrl('https://github.com/ish4ra/dockyard')).toBe(true);
    expect(isRestorableUrl('http://localhost:8080/dav')).toBe(true);
    expect(isRestorableUrl('javascript:alert(1)')).toBe(false);
    expect(isRestorableUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isRestorableUrl('chrome://extensions')).toBe(false);
    expect(isRestorableUrl('about:config')).toBe(false);
    expect(isRestorableUrl('file:///etc/passwd')).toBe(false);
    expect(isRestorableUrl('moz-extension://abc/newtab.html')).toBe(false);

    expect(normalizeUrl('github.com/ish4ra')).toBe('https://github.com/ish4ra');
    expect(normalizeUrl('javascript:alert(1)')).toBe('');
    expect(normalizeUrl('vbscript:msgbox(1)')).toBe('');
    expect(normalizeUrl('data:text/html,hi')).toBe('');

    expect(sanitizeWallpaperUrl('https://images.example.com/bg.webp')).toBe('https://images.example.com/bg.webp');
    expect(sanitizeWallpaperUrl('data:image/png;base64,iVBOR')).toBe('data:image/png;base64,iVBOR');
    expect(sanitizeWallpaperUrl('javascript:alert(1)')).toBe('');
  });

  it('preserves drag-and-drop bookmark ordering during cross-device 3-way merge and uses package version in exports', async () => {
    const { mergeDockyardSnapshots } = await import('@/lib/sync/merge');
    const { APP_VERSION } = await import('@/lib/version');
    const t0 = 1_700_000_000_000;
    const t1 = t0 + 5_000;
    const t2 = t0 + 10_000;

    // Local reordered b2 before b1 at t2 (newer than remote t1)
    const { merged } = mergeDockyardSnapshots(
      {
        workspaces: [{ id: 'ws1', name: 'Home', icon: 'Compass', order: 0, columns: 3, createdAt: t0, updatedAt: t0 }],
        collections: [
          {
            id: 'c1',
            workspaceId: 'ws1',
            title: 'Links',
            color: '#38BDF8',
            order: 0,
            displayLayout: 'list',
            iconSize: 'sm',
            tags: [],
            createdAt: t0,
            updatedAt: t2,
            items: [
              { id: 'b2', title: 'Second Created', url: 'https://two.test', tags: [], createdAt: t1, updatedAt: t2 },
              { id: 'b1', title: 'First Created', url: 'https://one.test', tags: [], createdAt: t0, updatedAt: t0 },
            ],
          },
        ],
        widgets: [],
        sessions: [],
        devices: [],
      },
      {
        workspaces: [{ id: 'ws1', name: 'Home', icon: 'Compass', order: 0, columns: 3, createdAt: t0, updatedAt: t0 }],
        collections: [
          {
            id: 'c1',
            workspaceId: 'ws1',
            title: 'Links',
            color: '#38BDF8',
            order: 0,
            displayLayout: 'list',
            iconSize: 'sm',
            tags: [],
            createdAt: t0,
            updatedAt: t1,
            items: [
              { id: 'b1', title: 'First Created', url: 'https://one.test', tags: [], createdAt: t0, updatedAt: t0 },
              { id: 'b2', title: 'Second Created', url: 'https://two.test', tags: [], createdAt: t1, updatedAt: t1 },
              { id: 'b3', title: 'Remote Added', url: 'https://three.test', tags: [], createdAt: t1, updatedAt: t1 },
            ],
          },
        ],
        widgets: [],
        sessions: [],
        devices: [],
      },
    );

    const col = merged.collections.find((c) => c.id === 'c1')!;
    expect(col.items.map((i) => i.id)).toEqual(['b2', 'b1', 'b3']);

    const fullBackup = JSON.parse(await exportFullBackupToJson(testDb));
    expect(fullBackup.appVersion).toBe(APP_VERSION);
    expect(APP_VERSION).toBe('0.3.2');
  });

  it('compares semantic versions accurately and detects non-store install channel safely', async () => {
    const { compareSemver, detectInstallChannel } = await import('@/lib/updater');
    expect(compareSemver('0.3.1', '0.3.0')).toBe(1);
    expect(compareSemver('v0.10.0', '0.3.9')).toBe(1);
    expect(compareSemver('v0.3.0', '0.3.0')).toBe(0);
    expect(compareSemver('0.2.9', '0.3.0')).toBe(-1);
    expect(compareSemver('0.3.0', '0.3.0-beta.1')).toBe(1);
    expect(compareSemver('0.3.0-beta.1', '0.3.0')).toBe(-1);
    expect(detectInstallChannel()).toBe('unpacked');
  });

  it('imports nested browser bookmark folders with clean paths, dedicated page reuse, and deduplication', async () => {
    const { importBookmarkTreeIntoDatabase } = await import('@/lib/import-export');
    const mockTree = [
      {
        id: '0',
        title: '',
        children: [
          {
            id: '1',
            title: 'Bookmarks bar',
            children: [
              { id: '10', title: 'GitHub', url: 'https://github.com' },
              {
                id: '11',
                title: 'Work',
                children: [
                  { id: '12', title: 'Linear', url: 'https://linear.app' },
                  {
                    id: '13',
                    title: 'Design',
                    children: [
                      { id: '14', title: 'Figma', url: 'https://figma.com' },
                    ],
                  },
                ],
              },
            ],
          },
          {
            id: '2',
            title: 'Other bookmarks',
            children: [
              { id: '20', title: 'MDN', url: 'https://developer.mozilla.org' },
              { id: '21', title: 'Unsafe', url: 'javascript:alert(1)' },
            ],
          },
        ],
      },
    ];

    const first = await importBookmarkTreeIntoDatabase(
      mockTree,
      'ws_home',
      { mode: 'new-page', pageName: 'Browser Bookmarks', dedupe: true },
      testDb,
    );
    expect(first.workspacesImported).toBe(1);
    expect(first.collectionsImported).toBe(4);
    expect(first.bookmarksImported).toBe(4);
    expect(first.bookmarksSkipped).toBe(0);

    const cols = await testDb.collections
      .where('workspaceId')
      .equals(first.targetWorkspaceId!)
      .toArray();
    expect(cols.map((c) => c.title).sort()).toEqual([
      'Bookmarks bar',
      'Other bookmarks',
      'Work',
      'Work / Design',
    ]);

    // Re-importing the exact same tree reuses the page and skips all 4 duplicates
    const second = await importBookmarkTreeIntoDatabase(
      mockTree,
      'ws_home',
      { mode: 'new-page', pageName: 'Browser Bookmarks', dedupe: true },
      testDb,
    );
    expect(second.workspacesImported).toBe(0);
    expect(second.collectionsImported).toBe(0);
    expect(second.bookmarksImported).toBe(0);
    expect(second.bookmarksSkipped).toBe(4);
    expect(second.targetWorkspaceId).toBe(first.targetWorkspaceId);
  });

  it('requests persistent storage safely when not already persisted and handles errors/missing APIs', async () => {
    const { requestPersistentStorage } = await import('@/lib/db');

    let persistCalls = 0;
    const alreadyPersisted = await requestPersistentStorage({
      persisted: async () => true,
      persist: async () => {
        persistCalls++;
        return true;
      },
    });
    expect(alreadyPersisted).toBe(true);
    expect(persistCalls).toBe(0);

    const newlyPersisted = await requestPersistentStorage({
      persisted: async () => false,
      persist: async () => {
        persistCalls++;
        return true;
      },
    });
    expect(newlyPersisted).toBe(true);
    expect(persistCalls).toBe(1);

    const rejected = await requestPersistentStorage({
      persisted: async () => false,
      persist: async () => {
        throw new Error('denied');
      },
    });
    expect(rejected).toBe(false);

    expect(await requestPersistentStorage(null)).toBe(false);
  });

  it('captures render errors in DockyardErrorBoundary with emergency backup & diagnostic report UI', async () => {
    const React = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const {
      DockyardErrorBoundary,
      buildEmergencyBackupFilename,
      formatBoundaryErrorReport,
    } = await import('@/components/ui/DockyardErrorBoundary');

    const filename = buildEmergencyBackupFilename(new Date('2026-12-21T11:45:00.000Z'));
    expect(filename).toBe('dockyard-emergency-backup-2026-12-21-11-45-00.json');

    const sampleError = new Error('Corrupted bookmark state');
    const derived = DockyardErrorBoundary.getDerivedStateFromError(sampleError);
    expect(derived.hasError).toBe(true);
    expect(derived.error).toBe(sampleError);

    const report = formatBoundaryErrorReport(sampleError, '\n    in StartpageView', 'newtab');
    expect(report).toContain('Dockyard v0.3.2 (newtab)');
    expect(report).toContain('Corrupted bookmark state');
    expect(report).toContain('in StartpageView');

    // Healthy render passes children through untouched
    const healthyHtml = renderToStaticMarkup(
      React.createElement(DockyardErrorBoundary, {
        scope: 'newtab',
        children: React.createElement('div', null, 'Dockyard Healthy'),
      }),
    );
    expect(healthyHtml).toContain('Dockyard Healthy');

    // Error state renders Reload + Emergency Backup + collapsible technical details
    const instance = new DockyardErrorBoundary({
      scope: 'popup',
      compact: true,
      children: React.createElement('div', null, 'Hidden'),
    });
    instance.state = {
      ...instance.state,
      ...derived,
      componentStack: '\n    in PopupApp',
    };
    const fallbackHtml = renderToStaticMarkup(instance.render() as React.ReactElement);
    expect(fallbackHtml).toContain('Reload Dockyard');
    expect(fallbackHtml).toContain('Download Emergency Backup (.json)');
    expect(fallbackHtml).toContain('Technical error details');
    expect(fallbackHtml).toContain('Corrupted bookmark state');
  });
});
