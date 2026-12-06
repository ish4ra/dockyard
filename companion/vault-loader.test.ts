import { describe, expect, it } from 'vitest';
import { encryptSyncText } from '@/lib/sync/crypto';
import type { DockyardFullBackupEnvelope, DockyardSessionExportEnvelope } from '@/types/schema';
import { createDemoVault, parseVaultText } from './vault-loader';

describe('Dockyard Companion Vault Loader', () => {
  it('parses Dockyard v2 backups and filters out soft-deleted tombstone records', async () => {
    const t0 = 1_700_000_000_000;
    const backup: DockyardFullBackupEnvelope = {
      format: 'dockyard-backup',
      version: 2,
      exportedAt: t0,
      appVersion: '0.2.0',
      workspaces: [
        { id: 'w1', name: 'Home', icon: 'Compass', order: 0, columns: 3, createdAt: t0, updatedAt: t0 },
        { id: 'w2', name: 'Deleted', icon: 'Trash', order: 1, columns: 3, createdAt: t0, updatedAt: t0, deletedAt: t0 + 10 },
      ],
      collections: [
        {
          id: 'c1',
          workspaceId: 'w1',
          title: 'Active Links',
          color: '#38BDF8',
          order: 0,
          displayLayout: 'list',
          iconSize: 'sm',
          tags: ['dev'],
          createdAt: t0,
          updatedAt: t0,
          items: [
            { id: 'b1', title: 'Keep', url: 'https://keep.test', tags: [], createdAt: t0 },
            { id: 'b2', title: 'Removed', url: 'https://removed.test', tags: [], createdAt: t0, deletedAt: t0 + 5 },
          ],
        },
      ],
      widgets: [],
      sessions: [],
      devices: [],
      settings: {
        themeId: 'emerald',
        styleId: 'precision',
        colorScheme: 'dark',
      },
    };

    const parsed = await parseVaultText(JSON.stringify(backup));
    expect(parsed.sourceFormat).toBe('dockyard-backup');
    expect(parsed.wasEncrypted).toBe(false);
    expect(parsed.workspaces.map((w) => w.id)).toEqual(['w1']);
    expect(parsed.collections[0].items.map((i) => i.id)).toEqual(['b1']);
    expect(parsed.appearance).toEqual({
      themeId: 'emerald',
      styleId: 'precision',
      colorScheme: 'dark',
    });
  });

  it('decrypts AES-GCM-256 encrypted sync vaults and rejects invalid passphrases', async () => {
    const payload = JSON.stringify({
      format: 'dockyard-backup',
      version: 2,
      exportedAt: Date.now(),
      appVersion: '0.2.0',
      workspaces: [],
      collections: [],
      widgets: [],
      sessions: [],
      devices: [],
    });
    const encrypted = await encryptSyncText(payload, 'harbor-secret-42');

    const unlocked = await parseVaultText(encrypted, 'harbor-secret-42');
    expect(unlocked.wasEncrypted).toBe(true);
    expect(unlocked.sourceFormat).toBe('dockyard-backup');

    await expect(parseVaultText(encrypted, 'wrong-pass')).rejects.toThrow();
    await expect(parseVaultText(encrypted, '')).rejects.toThrow();
  });

  it('parses portable dockyard-session exports cleanly', async () => {
    const sessionExport: DockyardSessionExportEnvelope = {
      format: 'dockyard-session',
      version: 1,
      exportedAt: Date.now(),
      appVersion: '0.2.0',
      sessions: [
        {
          id: 's1',
          name: 'Mobile Reading',
          kind: 'manual',
          tags: ['reading'],
          tabCount: 1,
          windowCount: 1,
          fingerprint: 'fp1',
          checksum: 'cs1',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          windows: [{ tabGroups: [], tabs: [{ title: 'WXT', url: 'https://wxt.dev', pinned: false, index: 0 }] }],
        },
      ],
    };

    const parsed = await parseVaultText(JSON.stringify(sessionExport));
    expect(parsed.sourceFormat).toBe('dockyard-session');
    expect(parsed.sessions).toHaveLength(1);
    expect(parsed.sessions[0].name).toBe('Mobile Reading');
  });

  it('provides a complete Midnight Harbor demo vault', () => {
    const demo = createDemoVault();
    expect(demo.appearance.themeId).toBe('harbor');
    expect(demo.appearance.styleId).toBe('glass');
    expect(demo.workspaces.length).toBeGreaterThanOrEqual(2);
    expect(demo.collections.length).toBeGreaterThanOrEqual(2);
    expect(demo.sessions.length).toBeGreaterThanOrEqual(2);
    expect(demo.devices.length).toBeGreaterThanOrEqual(2);
  });
});
