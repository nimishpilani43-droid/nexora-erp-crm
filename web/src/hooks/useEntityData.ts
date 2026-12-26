"use client";
import { useCallback, useEffect, useState } from "react";
import type { BaseEntity, EntityType } from "@shared/types";
import { apiFetch, isSimulatedOffline } from "@/lib/api";
import { cacheEntityList, cacheEntityOne, makePk, offlineDb, readLocalEntities } from "@/lib/offline/db";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { genId } from "@/lib/utils";

/**
 * Unified offline-first hook:
 * 1) Renders immediately from Dexie IndexedDB cache
 * 2) Refreshes from REST API when online
 * 3) Performs optimistic local writes + persistent Outbox enqueue when offline
 * 4) Reacts automatically to real-time WebSocket dataRevision bumps
 */
export function useEntityData<T extends BaseEntity>(entityType: EntityType) {
  const { user, organization } = useAuth();
  const { dataRevision, registerMutation, pushToast } = useSync();
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);

  const orgId = organization?.id || "";

  const load = useCallback(async () => {
    if (!orgId) return;
    // Always paint local IndexedDB immediately
    const local = await readLocalEntities<T>(entityType, orgId);
    if (local.length > 0) {
      setItems(local);
      setLoading(false);
    }

    if (isSimulatedOffline()) {
      setLoading(false);
      return;
    }

    try {
      const res = await apiFetch<{ items: T[] }>(`/entities/${entityType}`);
      await cacheEntityList(entityType, res.items);
      // Merge any pending local outbox creations so optimistic UI stays consistent
      const mergedLocal = await readLocalEntities<T>(entityType, orgId);
      setItems(mergedLocal.length >= res.items.length ? mergedLocal : res.items);
    } catch {
      // Offline fallback already displayed from IndexedDB
    } finally {
      setLoading(false);
    }
  }, [entityType, orgId]);

  useEffect(() => {
    void load();
  }, [load, dataRevision]);

  const createItem = useCallback(
    async (partial: Partial<T>): Promise<T | null> => {
      if (!user || !orgId) return null;
      const now = new Date().toISOString();
      const record = {
        ...partial,
        id: (partial.id as string) || genId(entityType.slice(0, 3)),
        organizationId: orgId,
        createdAt: now,
        updatedAt: now,
        createdBy: user.id,
        updatedBy: user.id,
        version: 1,
        deletedAt: null,
      } as unknown as T;

      // Optimistic local write
      await cacheEntityOne(entityType, record);
      setItems((prev) => [record, ...prev]);

      try {
        if (isSimulatedOffline()) throw new Error("SIMULATED_OFFLINE");
        const saved = await apiFetch<T>(`/entities/${entityType}`, {
          method: "POST",
          body: JSON.stringify(record),
        });
        await cacheEntityOne(entityType, saved);
        setItems((prev) => prev.map((i) => (i.id === record.id ? saved : i)));
        return saved;
      } catch {
        await registerMutation({
          entityType,
          entityId: record.id,
          operation: "CREATE",
          payload: record as unknown as Record<string, unknown>,
          baseVersion: 0,
          changedFields: Object.keys(record as unknown as Record<string, unknown>),
        });
        pushToast("Saved Offline", `Queued ${entityType} creation in Outbox.`, "warning");
        return record;
      }
    },
    [entityType, user, orgId, registerMutation, pushToast]
  );

  const updateItem = useCallback(
    async (id: string, patch: Partial<T>): Promise<T | null> => {
      if (!user || !orgId) return null;
      const existing = items.find((i) => i.id === id);
      if (!existing) return null;
      const now = new Date().toISOString();
      const updated = {
        ...existing,
        ...patch,
        id,
        organizationId: orgId,
        updatedAt: now,
        updatedBy: user.id,
        version: (existing.version || 1) + 1,
      } as T;

      // Optimistic local write
      await cacheEntityOne(entityType, updated);
      setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));

      try {
        if (isSimulatedOffline()) throw new Error("SIMULATED_OFFLINE");
        const saved = await apiFetch<T>(`/entities/${entityType}/${id}`, {
          method: "PATCH",
          body: JSON.stringify(patch),
        });
        await cacheEntityOne(entityType, saved);
        setItems((prev) => prev.map((i) => (i.id === id ? saved : i)));
        return saved;
      } catch {
        await registerMutation({
          entityType,
          entityId: id,
          operation: "UPDATE",
          payload: patch as unknown as Record<string, unknown>,
          baseVersion: existing.version || 1,
          changedFields: Object.keys(patch as unknown as Record<string, unknown>),
        });
        pushToast("Queued Offline", `Update saved locally and queued to sync.`, "warning");
        return updated;
      }
    },
    [entityType, user, orgId, items, registerMutation, pushToast]
  );

  const deleteItem = useCallback(
    async (id: string): Promise<void> => {
      if (!user || !orgId) return;
      const existing = items.find((i) => i.id === id);
      setItems((prev) => prev.filter((i) => i.id !== id));
      await offlineDb.entities.delete(makePk(entityType, id));

      try {
        if (isSimulatedOffline()) throw new Error("SIMULATED_OFFLINE");
        await apiFetch(`/entities/${entityType}/${id}`, { method: "DELETE" });
      } catch {
        await registerMutation({
          entityType,
          entityId: id,
          operation: "DELETE",
          payload: {},
          baseVersion: existing?.version || 1,
          changedFields: ["deletedAt"],
        });
        pushToast("Deleted Offline", "Deletion queued in sync outbox.", "warning");
      }
    },
    [entityType, user, orgId, items, registerMutation, pushToast]
  );

  return { items, loading, refresh: load, createItem, updateItem, deleteItem };
}
