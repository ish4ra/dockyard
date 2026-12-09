import type {
  BookmarkCollection,
  BookmarkItem,
  DeviceSnapshot,
  SavedSession,
  UtilityWidget,
  Workspace,
} from '@/types/schema';

export interface MergeableSnapshot {
  workspaces: Workspace[];
  collections: BookmarkCollection[];
  widgets: UtilityWidget[];
  sessions: SavedSession[];
  devices: DeviceSnapshot[];
}

export interface MergeStats {
  workspacesMerged: number;
  collectionsMerged: number;
  widgetsMerged: number;
  sessionsMerged: number;
  devicesMerged: number;
}

function getEffectiveTimestamp(entity: { updatedAt?: number; deletedAt?: number; createdAt?: number }): number {
  return Math.max(entity.updatedAt ?? 0, entity.deletedAt ?? 0, entity.createdAt ?? 0);
}

function mergeByIdLww<T extends { id: string; updatedAt?: number; deletedAt?: number; createdAt?: number }>(
  localList: T[],
  remoteList: T[],
): T[] {
  const map = new Map<string, T>();
  for (const item of localList) {
    map.set(item.id, item);
  }
  for (const remote of remoteList) {
    const local = map.get(remote.id);
    if (!local) {
      map.set(remote.id, remote);
      continue;
    }
    const localTs = getEffectiveTimestamp(local);
    const remoteTs = getEffectiveTimestamp(remote);
    if (remoteTs > localTs) {
      map.set(remote.id, remote);
    } else if (remoteTs === localTs && remote.deletedAt && !local.deletedAt) {
      map.set(remote.id, remote);
    }
  }
  return Array.from(map.values());
}

function mergeBookmarkItems(
  localItems: BookmarkItem[],
  remoteItems: BookmarkItem[],
  preferRemoteOrder: boolean,
): BookmarkItem[] {
  const map = new Map<string, BookmarkItem>();
  for (const item of localItems) {
    map.set(item.id, item);
  }
  for (const remote of remoteItems) {
    const local = map.get(remote.id);
    if (!local) {
      map.set(remote.id, remote);
      continue;
    }
    const localTs = getEffectiveTimestamp(local);
    const remoteTs = getEffectiveTimestamp(remote);
    if (remoteTs > localTs || (remoteTs === localTs && remote.deletedAt && !local.deletedAt)) {
      map.set(remote.id, remote);
    }
  }

  // Preserve manual drag-and-drop order from the newer collection, then append items only in the other side
  const primaryList = preferRemoteOrder ? remoteItems : localItems;
  const secondaryList = preferRemoteOrder ? localItems : remoteItems;
  const ordered: BookmarkItem[] = [];
  const emitted = new Set<string>();

  for (const item of [...primaryList, ...secondaryList]) {
    if (emitted.has(item.id)) continue;
    const resolved = map.get(item.id);
    if (resolved) {
      ordered.push(resolved);
      emitted.add(item.id);
    }
  }

  return ordered;
}

function mergeCollections(
  localCols: BookmarkCollection[],
  remoteCols: BookmarkCollection[],
): BookmarkCollection[] {
  const map = new Map<string, BookmarkCollection>();
  for (const col of localCols) {
    map.set(col.id, col);
  }

  for (const remote of remoteCols) {
    const local = map.get(remote.id);
    if (!local) {
      map.set(remote.id, remote);
      continue;
    }

    const localTs = getEffectiveTimestamp(local);
    const remoteTs = getEffectiveTimestamp(remote);

    // If either side deleted the entire collection more recently, respect the tombstone
    if (remote.deletedAt && remote.deletedAt >= localTs) {
      map.set(remote.id, remote);
      continue;
    }
    if (local.deletedAt && local.deletedAt >= remoteTs) {
      map.set(remote.id, local);
      continue;
    }

    // Both active: merge metadata by LWW and union-merge individual bookmark items with tombstones
    const preferRemote = remoteTs > localTs;
    const winnerMeta = preferRemote ? remote : local;
    map.set(remote.id, {
      ...winnerMeta,
      items: mergeBookmarkItems(local.items ?? [], remote.items ?? [], preferRemote),
      updatedAt: Math.max(local.updatedAt, remote.updatedAt),
    });
  }

  return Array.from(map.values()).sort((a, b) => a.order - b.order);
}

function mergeSessions(localSessions: SavedSession[], remoteSessions: SavedSession[]): SavedSession[] {
  const byId = new Map<string, SavedSession>();
  const activeFingerprints = new Set<string>();

  for (const s of localSessions) {
    byId.set(s.id, s);
    if (!s.deletedAt && s.fingerprint) activeFingerprints.add(s.fingerprint);
  }

  for (const remote of remoteSessions) {
    const local = byId.get(remote.id);
    if (local) {
      const localTs = getEffectiveTimestamp(local);
      const remoteTs = getEffectiveTimestamp(remote);
      if (remoteTs > localTs || (remoteTs === localTs && remote.deletedAt && !local.deletedAt)) {
        byId.set(remote.id, remote);
      }
      continue;
    }

    // Avoid duplicating identical auto-save snapshots across devices with different IDs
    if (
      !remote.deletedAt &&
      (remote.kind === 'auto-interval' || remote.kind === 'auto-window-close') &&
      remote.fingerprint &&
      activeFingerprints.has(remote.fingerprint)
    ) {
      continue;
    }

    byId.set(remote.id, remote);
    if (!remote.deletedAt && remote.fingerprint) {
      activeFingerprints.add(remote.fingerprint);
    }
  }

  return Array.from(byId.values()).sort((a, b) => b.createdAt - a.createdAt);
}

function mergeDevices(localDevices: DeviceSnapshot[], remoteDevices: DeviceSnapshot[]): DeviceSnapshot[] {
  const map = new Map<string, DeviceSnapshot>();
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000; // Keep active devices from last 30 days

  for (const d of [...localDevices, ...remoteDevices]) {
    if (!d?.deviceId || d.updatedAt < cutoff) continue;
    const prev = map.get(d.deviceId);
    if (!prev || d.updatedAt > prev.updatedAt) {
      map.set(d.deviceId, d);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function mergeDockyardSnapshots(
  local: MergeableSnapshot,
  remote: MergeableSnapshot,
): { merged: MergeableSnapshot; stats: MergeStats } {
  const workspaces = mergeByIdLww(local.workspaces, remote.workspaces).sort((a, b) => a.order - b.order);
  const collections = mergeCollections(local.collections, remote.collections);
  const widgets = mergeByIdLww(local.widgets, remote.widgets).sort((a, b) => a.order - b.order);
  const sessions = mergeSessions(local.sessions, remote.sessions);
  const devices = mergeDevices(local.devices, remote.devices);

  return {
    merged: { workspaces, collections, widgets, sessions, devices },
    stats: {
      workspacesMerged: workspaces.filter((w) => !w.deletedAt).length,
      collectionsMerged: collections.filter((c) => !c.deletedAt).length,
      widgetsMerged: widgets.filter((w) => !w.deletedAt).length,
      sessionsMerged: sessions.filter((s) => !s.deletedAt).length,
      devicesMerged: devices.length,
    },
  };
}
