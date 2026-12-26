import { Router } from "express";
import { requireAuth } from "../auth";
import { db } from "../db/store";
import { ALL_ENTITY_TYPES } from "../db/types";
import { processSyncBatch, resolveConflict } from "../services/syncEngine";
import type { EntityType, SyncMutation } from "../../../shared/types";

const router = Router();

// Lightweight connectivity heartbeat ping
router.get("/ping", (_req, res) => {
  res.json({ ok: true, serverTimestamp: new Date().toISOString() });
});

// Pull full snapshot or deltas since timestamp for IndexedDB hydration
router.get("/pull", requireAuth, (req, res) => {
  const since = typeof req.query.since === "string" ? req.query.since : null;
  const sinceMs = since ? new Date(since).getTime() : 0;
  const orgId = req.auth!.organizationId;

  const data: Record<string, unknown[]> = {};
  for (const entity of ALL_ENTITY_TYPES) {
    const items = db.list(entity, orgId, true);
    data[entity] = sinceMs
      ? items.filter((i) => new Date(i.updatedAt).getTime() > sinceMs)
      : items;
  }

  const conflicts = db.raw.conflicts.filter((c) => c.organizationId === orgId && !c.resolved);
  res.json({
    data,
    conflicts,
    fullSnapshot: !sinceMs,
    serverTimestamp: new Date().toISOString(),
  });
});

// Push queued offline mutations (Outbox batch)
router.post("/push", requireAuth, (req, res) => {
  const mutations = Array.isArray(req.body?.mutations)
    ? (req.body.mutations as SyncMutation[])
    : [];
  const result = processSyncBatch(
    req.auth!.organizationId,
    { userId: req.auth!.userId, name: req.auth!.name, role: req.auth!.role },
    mutations
  );
  res.json(result);
});

router.get("/conflicts", requireAuth, (req, res) => {
  const includeResolved = req.query.all === "true";
  const items = db.raw.conflicts.filter(
    (c) => c.organizationId === req.auth!.organizationId && (includeResolved || !c.resolved)
  );
  res.json({ items });
});

router.post("/conflicts/:id/resolve", requireAuth, (req, res) => {
  const { resolution, mergedData } = req.body as {
    resolution: "KEEP_CLIENT" | "KEEP_SERVER" | "MERGE";
    mergedData?: Record<string, unknown>;
  };
  if (!["KEEP_CLIENT", "KEEP_SERVER", "MERGE"].includes(resolution)) {
    res.status(400).json({ error: "Invalid resolution strategy" });
    return;
  }
  const result = resolveConflict(
    req.auth!.organizationId,
    String(req.params.id),
    resolution,
    mergedData,
    { userId: req.auth!.userId, name: req.auth!.name, role: req.auth!.role }
  );
  if (!result) {
    res.status(404).json({ error: "Conflict record not found" });
    return;
  }
  res.json(result);
});

// Demo helper: simulate a concurrent server edit to trigger the Conflict Review Drawer
router.post("/simulate-conflict", requireAuth, (req, res) => {
  const entityType = (req.body?.entityType as EntityType) || "stockLevels";
  const items = db.list(entityType, req.auth!.organizationId);
  const first = items[0] as unknown as Record<string, unknown> | undefined;
  if (!first) {
    res.status(404).json({ error: "No record available" });
    return;
  }
  const currentVersion = Number(first.version || 1);
  const serverField = entityType === "stockLevels" ? "quantityOnHand" : "notes";
  const result = processSyncBatch(
    req.auth!.organizationId,
    { userId: req.auth!.userId, name: req.auth!.name, role: req.auth!.role },
    [
      {
        mutationId: `sim-${Date.now()}`,
        entityType,
        entityId: String(first.id),
        operation: "UPDATE",
        payload: {
          [serverField]: entityType === "stockLevels" ? Number(first.quantityOnHand || 10) + 5 : "Offline field update",
        },
        baseVersion: Math.max(0, currentVersion - 1),
        clientTimestamp: new Date().toISOString(),
        userId: req.auth!.userId,
        userName: req.auth!.name,
        organizationId: req.auth!.organizationId,
        changedFields: [serverField],
        retryCount: 0,
        status: "PENDING",
      },
    ]
  );
  res.json(result);
});

export default router;
