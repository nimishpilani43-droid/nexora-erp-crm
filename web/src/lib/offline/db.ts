import Dexie, { type Table } from "dexie";
import type { ConflictRecord, EntityType, SyncMutation } from "@shared/types";

export interface LocalEntityRow {
  /** Composite key: `${entityType}:${id}` */
  pk: string;
  entityType: EntityType;
  id: string;
  organizationId: string;
  updatedAt: string;
  version: number;
  deletedAt?: string | null;
  data: Record<string, unknown>;
}

export interface SyncMeta {
  key: string;
  value: string;
}

class NexoraOfflineDB extends Dexie {
  entities!: Table<LocalEntityRow, string>;
  outbox!: Table<SyncMutation, string>;
  conflicts!: Table<ConflictRecord, string>;
  meta!: Table<SyncMeta, string>;

  constructor() {
    super("nexora_erp_crm_v1");
    this.version(1).stores({
      entities: "pk, entityType, id, organizationId, updatedAt, [organizationId+entityType]",
      outbox: "mutationId, status, entityType, organizationId, clientTimestamp",
      conflicts: "id, organizationId, resolved, entityType",
      meta: "key",
    });
  }
}

export const offlineDb = new NexoraOfflineDB();

export function makePk(entityType: EntityType, id: string): string {
  return `${entityType}:${id}`;
}

export async function cacheEntityList<T extends { id: string; organizationId: string; updatedAt: string; version?: number; deletedAt?: string | null }>(
  entityType: EntityType,
  items: T[]
): Promise<void> {
  if (!items.length) return;
  const rows: LocalEntityRow[] = items.map((item) => ({
    pk: makePk(entityType, item.id),
    entityType,
    id: item.id,
    organizationId: item.organizationId,
    updatedAt: item.updatedAt,
    version: item.version || 1,
    deletedAt: item.deletedAt ?? null,
    data: item as unknown as Record<string, unknown>,
  }));
  await offlineDb.entities.bulkPut(rows);
}

export async function cacheEntityOne<T extends { id: string; organizationId: string; updatedAt: string; version?: number; deletedAt?: string | null }>(
  entityType: EntityType,
  item: T
): Promise<void> {
  await offlineDb.entities.put({
    pk: makePk(entityType, item.id),
    entityType,
    id: item.id,
    organizationId: item.organizationId,
    updatedAt: item.updatedAt,
    version: item.version || 1,
    deletedAt: item.deletedAt ?? null,
    data: item as unknown as Record<string, unknown>,
  });
}

export async function readLocalEntities<T>(entityType: EntityType, organizationId: string): Promise<T[]> {
  const rows = await offlineDb.entities
    .where("[organizationId+entityType]")
    .equals([organizationId, entityType])
    .toArray();
  return rows
    .filter((r) => !r.deletedAt)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .map((r) => r.data as unknown as T);
}

export async function enqueueMutation(mut: SyncMutation): Promise<void> {
  await offlineDb.outbox.put(mut);
}

export async function getPendingMutations(organizationId?: string): Promise<SyncMutation[]> {
  const all = await offlineDb.outbox.toArray();
  return all
    .filter((m) => (m.status === "PENDING" || m.status === "FAILED") && (!organizationId || m.organizationId === organizationId))
    .sort((a, b) => new Date(a.clientTimestamp).getTime() - new Date(b.clientTimestamp).getTime());
}

export async function setMeta(key: string, value: string): Promise<void> {
  await offlineDb.meta.put({ key, value });
}

export async function getMeta(key: string): Promise<string | undefined> {
  return (await offlineDb.meta.get(key))?.value;
}
