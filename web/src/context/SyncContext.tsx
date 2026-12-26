"use client";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ConflictRecord, EntityType, SyncMutation, WsEvent } from "@shared/types";
import {
  apiFetch,
  getStoredToken,
  isSimulatedOffline,
  pingServer,
  setSimulatedOffline,
  WS_URL,
} from "@/lib/api";
import {
  cacheEntityList,
  cacheEntityOne,
  enqueueMutation,
  getMeta,
  getPendingMutations,
  offlineDb,
  setMeta,
} from "@/lib/offline/db";
import { useAuth } from "./AuthContext";

export type SyncStatus = "online" | "offline" | "syncing" | "conflict";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: "info" | "success" | "warning" | "error";
}

interface SyncContextValue {
  status: SyncStatus;
  isOnline: boolean;
  simulatedOffline: boolean;
  pendingCount: number;
  conflicts: ConflictRecord[];
  lastSyncedAt: string | null;
  onlineUsers: string[];
  conflictDrawerOpen: boolean;
  setConflictDrawerOpen: (open: boolean) => void;
  toggleSimulatedOffline: () => void;
  forceSync: () => Promise<void>;
  refreshConflicts: () => Promise<void>;
  resolveConflict: (id: string, resolution: "KEEP_CLIENT" | "KEEP_SERVER" | "MERGE", mergedData?: Record<string, unknown>) => Promise<void>;
  pushToast: (title: string, description?: string, tone?: ToastMessage["tone"]) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  dataRevision: number;
  bumpRevision: () => void;
  registerMutation: (mut: Omit<SyncMutation, "mutationId" | "retryCount" | "status" | "userId" | "userName" | "organizationId" | "clientTimestamp">) => Promise<void>;
}

const SyncContext = createContext<SyncContextValue>({
  status: "online",
  isOnline: true,
  simulatedOffline: false,
  pendingCount: 0,
  conflicts: [],
  lastSyncedAt: null,
  onlineUsers: [],
  conflictDrawerOpen: false,
  setConflictDrawerOpen: () => {},
  toggleSimulatedOffline: () => {},
  forceSync: async () => {},
  refreshConflicts: async () => {},
  resolveConflict: async () => {},
  pushToast: () => {},
  toasts: [],
  dismissToast: () => {},
  dataRevision: 0,
  bumpRevision: () => {},
  registerMutation: async () => {},
});

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { user, organization } = useAuth();
  const [isOnline, setIsOnline] = useState(true);
  const [simulatedOffline, setSimOff] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [conflicts, setConflicts] = useState<ConflictRecord[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
  const [conflictDrawerOpen, setConflictDrawerOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [dataRevision, setDataRevision] = useState(0);

  const backoffRef = useRef(1000);
  const syncingRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);

  const bumpRevision = useCallback(() => setDataRevision((r) => r + 1), []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (title: string, description?: string, tone: ToastMessage["tone"] = "info") => {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [{ id, title, description, tone }, ...prev].slice(0, 4));
      setTimeout(() => dismissToast(id), 4500);
    },
    [dismissToast]
  );

  const refreshLocalCounts = useCallback(async () => {
    if (!organization) return;
    const pending = await getPendingMutations(organization.id);
    setPendingCount(pending.length);
    const localConflicts = await offlineDb.conflicts
      .where("organizationId")
      .equals(organization.id)
      .toArray();
    setConflicts(localConflicts.filter((c) => !c.resolved));
  }, [organization]);

  const refreshConflicts = useCallback(async () => {
    if (!organization) return;
    try {
      const res = await apiFetch<{ items: ConflictRecord[] }>("/sync/conflicts");
      await offlineDb.conflicts.clear();
      if (res.items.length) await offlineDb.conflicts.bulkPut(res.items);
      setConflicts(res.items.filter((c) => !c.resolved));
    } catch {
      await refreshLocalCounts();
    }
  }, [organization, refreshLocalCounts]);

  const pullSnapshotOrDeltas = useCallback(
    async (full = false) => {
      if (!user || !organization) return;
      const metaKey = `lastSync:${organization.id}`;
      const since = full ? undefined : await getMeta(metaKey);
      const q = since ? `?since=${encodeURIComponent(since)}` : "";
      const res = await apiFetch<{
        data: Record<string, { id: string; organizationId: string; updatedAt: string; version?: number; deletedAt?: string | null }[]>;
        conflicts: ConflictRecord[];
        serverTimestamp: string;
      }>(`/sync/pull${q}`);

      for (const [entity, items] of Object.entries(res.data)) {
        if (items && items.length) {
          await cacheEntityList(entity as EntityType, items);
        }
      }
      await offlineDb.conflicts.clear();
      if (res.conflicts.length) {
        await offlineDb.conflicts.bulkPut(res.conflicts);
      }
      setConflicts(res.conflicts.filter((c) => !c.resolved));
      await setMeta(metaKey, res.serverTimestamp);
      setLastSyncedAt(res.serverTimestamp);
      bumpRevision();
    },
    [user, organization, bumpRevision]
  );

  const forceSync = useCallback(async () => {
    if (!user || !organization || syncingRef.current) return;
    const reachable = await pingServer();
    setIsOnline(reachable);
    if (!reachable) {
      pushToast("Still Offline", "Changes remain safely queued in IndexedDB outbox.", "warning");
      await refreshLocalCounts();
      return;
    }

    syncingRef.current = true;
    setSyncing(true);
    try {
      const pending = await getPendingMutations(organization.id);
      if (pending.length > 0) {
        const res = await apiFetch<{
          acked: string[];
          merged: { mutationId: string }[];
          conflicts: ConflictRecord[];
          errors: { mutationId: string; error: string }[];
          serverTimestamp: string;
        }>("/sync/push", {
          method: "POST",
          body: JSON.stringify({ mutations: pending }),
        });

        for (const id of res.acked) {
          await offlineDb.outbox.delete(id);
        }
        for (const c of res.conflicts) {
          await offlineDb.conflicts.put(c);
          // Mark mutation handled
          await offlineDb.outbox
            .where("entityId")
            .equals(c.entityId)
            .delete();
        }
        if (res.conflicts.length > 0) {
          pushToast(
            `${res.conflicts.length} Conflict(s) Detected`,
            "Open the Conflict Review Drawer to resolve critical edits.",
            "warning"
          );
        } else if (res.acked.length > 0) {
          pushToast("Outbox Synced", `${res.acked.length} offline change(s) pushed to server.`, "success");
        }
      }

      await pullSnapshotOrDeltas(false);
      backoffRef.current = 1000;
    } catch (err) {
      // Exponential backoff retry
      const delay = Math.min(30000, backoffRef.current);
      backoffRef.current = delay * 2;
      console.warn("[sync] Sync failed, backoff", delay, err);
    } finally {
      syncingRef.current = false;
      setSyncing(false);
      await refreshLocalCounts();
    }
  }, [user, organization, pullSnapshotOrDeltas, refreshLocalCounts, pushToast]);

  const registerMutation = useCallback<SyncContextValue["registerMutation"]>(
    async (mut) => {
      if (!user || !organization) return;
      const full: SyncMutation = {
        ...mut,
        mutationId: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `mut-${Date.now()}`,
        clientTimestamp: new Date().toISOString(),
        userId: user.id,
        userName: user.name,
        organizationId: organization.id,
        retryCount: 0,
        status: "PENDING",
      };
      await enqueueMutation(full);
      await refreshLocalCounts();
      if (isOnline && !isSimulatedOffline()) {
        void forceSync();
      }
    },
    [user, organization, isOnline, forceSync, refreshLocalCounts]
  );

  const toggleSimulatedOffline = useCallback(() => {
    const next = !isSimulatedOffline();
    setSimulatedOffline(next);
    setSimOff(next);
    if (next) {
      setIsOnline(false);
      pushToast("Simulated Offline Mode ON", "Writes now go to IndexedDB Outbox queue.", "warning");
    } else {
      pushToast("Simulated Offline Mode OFF", "Reconnecting and flushing queued mutations...", "info");
      void forceSync();
    }
  }, [forceSync, pushToast]);

  const resolveConflict = useCallback(
    async (
      id: string,
      resolution: "KEEP_CLIENT" | "KEEP_SERVER" | "MERGE",
      mergedData?: Record<string, unknown>
    ) => {
      const res = await apiFetch<{ conflict: ConflictRecord; record?: { id: string; organizationId: string; updatedAt: string; version?: number } }>(
        `/sync/conflicts/${id}/resolve`,
        {
          method: "POST",
          body: JSON.stringify({ resolution, mergedData }),
        }
      );
      await offlineDb.conflicts.put(res.conflict);
      if (res.record) {
        await cacheEntityOne(res.conflict.entityType, res.record);
      }
      await refreshLocalCounts();
      bumpRevision();
      pushToast("Conflict Resolved", `${res.conflict.recordLabel} updated (${resolution}).`, "success");
    },
    [refreshLocalCounts, bumpRevision, pushToast]
  );

  // Register Service Worker
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
      navigator.serviceWorker.addEventListener("message", (event) => {
        if (event.data?.type === "TRIGGER_SYNC") void forceSync();
      });
    }
    setSimOff(isSimulatedOffline());
  }, [forceSync]);

  // Initial hydration on login
  useEffect(() => {
    if (!user || !organization) return;
    void refreshLocalCounts();
    void (async () => {
      const reachable = await pingServer();
      setIsOnline(reachable);
      if (reachable) {
        await pullSnapshotOrDeltas(true).catch(() => {});
      }
    })();
  }, [user, organization, pullSnapshotOrDeltas, refreshLocalCounts]);

  // Online/offline listeners + heartbeat ping every 15s
  useEffect(() => {
    const onOnline = () => {
      if (!isSimulatedOffline()) {
        pushToast("Back Online", "Auto-syncing pending offline changes...", "info");
        void forceSync();
      }
    };
    const onOffline = () => {
      setIsOnline(false);
      pushToast("Network Disconnected", "Working offline with IndexedDB cache.", "warning");
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const interval = setInterval(async () => {
      if (isSimulatedOffline()) {
        setIsOnline(false);
        return;
      }
      const ok = await pingServer();
      setIsOnline((prev) => {
        if (!prev && ok && user) {
          void forceSync();
        }
        return ok;
      });
    }, 15000);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      clearInterval(interval);
    };
  }, [forceSync, pushToast, user]);

  // WebSocket live real-time updates
  useEffect(() => {
    if (!user || !organization || simulatedOffline) {
      wsRef.current?.close();
      wsRef.current = null;
      return;
    }
    const token = getStoredToken();
    if (!token) return;

    const ws = new WebSocket(`${WS_URL}?token=${encodeURIComponent(token)}`);
    wsRef.current = ws;

    ws.onmessage = async (ev) => {
      try {
        const msg = JSON.parse(ev.data) as WsEvent;
        if (msg.type === "PRESENCE" && Array.isArray(msg.data?.users)) {
          setOnlineUsers(msg.data.users as string[]);
        } else if (msg.type === "ENTITY_CHANGED" && msg.entityType && msg.data) {
          const item = msg.data as { id: string; organizationId: string; updatedAt: string; version?: number; deletedAt?: string | null };
          if (msg.operation === "DELETE") {
            await offlineDb.entities.delete(`${msg.entityType}:${msg.entityId}`);
          } else if (item.id) {
            await cacheEntityOne(msg.entityType, item);
          }
          bumpRevision();
        } else if (msg.type === "NOTIFICATION" && msg.notification) {
          pushToast(msg.notification.title, msg.notification.message, "info");
          bumpRevision();
        } else if (msg.type === "CONFLICT_DETECTED" && msg.data) {
          await offlineDb.conflicts.put(msg.data as unknown as ConflictRecord);
          await refreshLocalCounts();
          pushToast("Conflict Detected", "A critical record requires manual review.", "warning");
        }
      } catch {
        // ignore parse error
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [user, organization, simulatedOffline, bumpRevision, pushToast, refreshLocalCounts]);

  const status: SyncStatus =
    conflicts.length > 0
      ? "conflict"
      : syncing
      ? "syncing"
      : !isOnline || simulatedOffline
      ? "offline"
      : "online";

  return (
    <SyncContext.Provider
      value={{
        status,
        isOnline,
        simulatedOffline,
        pendingCount,
        conflicts,
        lastSyncedAt,
        onlineUsers,
        conflictDrawerOpen,
        setConflictDrawerOpen,
        toggleSimulatedOffline,
        forceSync,
        refreshConflicts,
        resolveConflict,
        pushToast,
        toasts,
        dismissToast,
        dataRevision,
        bumpRevision,
        registerMutation,
      }}
    >
      {children}
    </SyncContext.Provider>
  );
}

export function useSync() {
  return useContext(SyncContext);
}
