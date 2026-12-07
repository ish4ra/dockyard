import { createId, db, type DockyardDB } from '@/lib/db';
import type { BookmarkItem } from '@/types/schema';

export const DND_MIME_BOOKMARK = 'application/x-dockyard-bookmark';
export const DND_MIME_COLLECTION = 'application/x-dockyard-collection';

export interface BookmarkDragPayload {
  sourceColId: string;
  bookmarkId: string;
}

export interface CollectionDragPayload {
  collectionId: string;
  workspaceId: string;
}

/**
 * Reorders a bookmark within the same collection or moves it cleanly across
 * collections using a tombstone on the source so 3-way sync never duplicates it.
 */
export async function moveBookmarkInDb(
  sourceColId: string,
  bookmarkId: string,
  targetColId: string,
  targetBookmarkId?: string,
  database: DockyardDB = db,
): Promise<boolean> {
  if (sourceColId === targetColId && bookmarkId === targetBookmarkId) {
    return false;
  }

  const now = Date.now();
  return database.transaction('rw', [database.collections], async () => {
    const sourceCol = await database.collections.get(sourceColId);
    if (!sourceCol) return false;

    const moving = sourceCol.items.find((i) => i.id === bookmarkId && !i.deletedAt);
    if (!moving) return false;

    if (sourceColId === targetColId) {
      const tombstones = sourceCol.items.filter((i) => Boolean(i.deletedAt));
      const active = sourceCol.items.filter((i) => !i.deletedAt && i.id !== bookmarkId);
      const insertAt = targetBookmarkId
        ? active.findIndex((i) => i.id === targetBookmarkId)
        : -1;

      const updatedMoving: BookmarkItem = { ...moving, updatedAt: now };
      if (insertAt >= 0) {
        active.splice(insertAt, 0, updatedMoving);
      } else {
        active.push(updatedMoving);
      }

      await database.collections.put({
        ...sourceCol,
        items: [...active, ...tombstones],
        updatedAt: now,
      });
      return true;
    }

    const targetCol = await database.collections.get(targetColId);
    if (!targetCol) return false;

    // Tombstone the source item so cross-device 3-way merge propagates the move cleanly
    const nextSourceItems = sourceCol.items.map((i) =>
      i.id === bookmarkId ? { ...i, deletedAt: now, updatedAt: now } : i,
    );

    const clonedForTarget: BookmarkItem = {
      ...moving,
      id: createId('bm'),
      deletedAt: undefined,
      updatedAt: now,
    };

    const targetTombstones = targetCol.items.filter((i) => Boolean(i.deletedAt));
    const targetActive = targetCol.items.filter((i) => !i.deletedAt);
    const insertAt = targetBookmarkId
      ? targetActive.findIndex((i) => i.id === targetBookmarkId)
      : -1;

    if (insertAt >= 0) {
      targetActive.splice(insertAt, 0, clonedForTarget);
    } else {
      targetActive.push(clonedForTarget);
    }

    await database.collections.put({
      ...sourceCol,
      items: nextSourceItems,
      updatedAt: now,
    });
    await database.collections.put({
      ...targetCol,
      items: [...targetActive, ...targetTombstones],
      updatedAt: now,
    });
    return true;
  });
}

/**
 * Reorders active collections inside a workspace and persists updated sequential order indices.
 */
export async function reorderCollectionsInDb(
  workspaceId: string,
  sourceColId: string,
  targetColId: string,
  database: DockyardDB = db,
): Promise<boolean> {
  if (sourceColId === targetColId) return false;
  const now = Date.now();

  return database.transaction('rw', [database.collections], async () => {
    const allInWs = await database.collections.where('workspaceId').equals(workspaceId).toArray();
    const active = allInWs
      .filter((c) => !c.deletedAt)
      .sort((a, b) => a.order - b.order);

    const fromIdx = active.findIndex((c) => c.id === sourceColId);
    const toIdx = active.findIndex((c) => c.id === targetColId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return false;

    const [moved] = active.splice(fromIdx, 1);
    active.splice(toIdx, 0, moved);

    for (let idx = 0; idx < active.length; idx++) {
      if (active[idx].order !== idx || active[idx].id === sourceColId) {
        await database.collections.put({
          ...active[idx],
          order: idx,
          updatedAt: now,
        });
      }
    }
    return true;
  });
}
