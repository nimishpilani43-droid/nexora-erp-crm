import { Router } from "express";
import { v4 as uuid } from "uuid";
import { requireAuth } from "../auth";
import { db } from "../db/store";
import { ALL_ENTITY_TYPES } from "../db/types";
import { hasPermission, MODULE_ENTITY_MAP } from "../../../shared/rbac";
import type { BaseEntity, EntityType } from "../../../shared/types";
import { logAudit } from "../services/auditService";
import { hub } from "../ws/hub";

const router = Router();

function validateEntity(raw: string): EntityType | null {
  return ALL_ENTITY_TYPES.includes(raw as EntityType) ? (raw as EntityType) : null;
}

router.get("/:entity", requireAuth, (req, res) => {
  const entity = validateEntity(String(req.params.entity));
  if (!entity) {
    res.status(404).json({ error: `Unknown entity: ${String(req.params.entity)}` });
    return;
  }
  const mod = MODULE_ENTITY_MAP[entity] || "dashboard";
  if (!hasPermission(req.auth!.role, mod, "read")) {
    res.status(403).json({ error: `Forbidden on ${entity}` });
    return;
  }
  const items = db.list(entity, req.auth!.organizationId);
  res.json({ items, total: items.length, serverTimestamp: new Date().toISOString() });
});

router.get("/:entity/:id", requireAuth, (req, res) => {
  const entity = validateEntity(String(req.params.entity));
  const id = String(req.params.id);
  if (!entity) {
    res.status(404).json({ error: `Unknown entity: ${String(req.params.entity)}` });
    return;
  }
  const item = db.findById(entity, req.auth!.organizationId, id);
  if (!item || item.deletedAt) {
    res.status(404).json({ error: "Record not found" });
    return;
  }
  res.json(item);
});

router.post("/:entity", requireAuth, (req, res) => {
  const entity = validateEntity(String(req.params.entity));
  if (!entity) {
    res.status(404).json({ error: `Unknown entity: ${String(req.params.entity)}` });
    return;
  }
  const mod = MODULE_ENTITY_MAP[entity] || "dashboard";
  if (!hasPermission(req.auth!.role, mod, "create")) {
    res.status(403).json({ error: `Forbidden: cannot create ${entity}` });
    return;
  }
  const now = new Date().toISOString();
  const payload = req.body as Record<string, unknown>;
  const record: BaseEntity = {
    ...payload,
    id: (payload.id as string) || `${entity.slice(0, 3)}-${uuid().slice(0, 8)}`,
    organizationId: req.auth!.organizationId,
    createdAt: (payload.createdAt as string) || now,
    updatedAt: now,
    createdBy: req.auth!.userId,
    updatedBy: req.auth!.userId,
    version: 1,
    deletedAt: null,
  } as BaseEntity;
  db.upsert(entity, record);

  logAudit({
    organizationId: req.auth!.organizationId,
    actorId: req.auth!.userId,
    actorName: req.auth!.name,
    actorRole: req.auth!.role,
    action: "CREATE",
    entityType: entity,
    entityId: record.id,
    summary: `Created ${entity} record ${record.id}`,
    after: record as unknown as Record<string, unknown>,
  });

  hub.broadcast({
    type: "ENTITY_CHANGED",
    organizationId: req.auth!.organizationId,
    entityType: entity,
    entityId: record.id,
    operation: "CREATE",
    data: record as unknown as Record<string, unknown>,
    actorName: req.auth!.name,
    timestamp: now,
  });

  res.status(201).json(record);
});

router.patch("/:entity/:id", requireAuth, (req, res) => {
  const entity = validateEntity(String(req.params.entity));
  const id = String(req.params.id);
  if (!entity) {
    res.status(404).json({ error: `Unknown entity: ${String(req.params.entity)}` });
    return;
  }
  const mod = MODULE_ENTITY_MAP[entity] || "dashboard";
  if (!hasPermission(req.auth!.role, mod, "update")) {
    res.status(403).json({ error: `Forbidden: cannot update ${entity}` });
    return;
  }
  const existing = db.findById(entity, req.auth!.organizationId, id);
  if (!existing || existing.deletedAt) {
    res.status(404).json({ error: "Record not found" });
    return;
  }
  const before = { ...(existing as unknown as Record<string, unknown>) };
  const now = new Date().toISOString();
  const updated: BaseEntity = {
    ...before,
    ...(req.body as Record<string, unknown>),
    id: existing.id,
    organizationId: req.auth!.organizationId,
    updatedAt: now,
    updatedBy: req.auth!.userId,
    version: (existing.version || 1) + 1,
  } as BaseEntity;
  db.upsert(entity, updated);

  logAudit({
    organizationId: req.auth!.organizationId,
    actorId: req.auth!.userId,
    actorName: req.auth!.name,
    actorRole: req.auth!.role,
    action: "UPDATE",
    entityType: entity,
    entityId: existing.id,
    summary: `Updated ${entity} record ${existing.id}`,
    before,
    after: updated as unknown as Record<string, unknown>,
  });

  hub.broadcast({
    type: "ENTITY_CHANGED",
    organizationId: req.auth!.organizationId,
    entityType: entity,
    entityId: updated.id,
    operation: "UPDATE",
    data: updated as unknown as Record<string, unknown>,
    actorName: req.auth!.name,
    timestamp: now,
  });

  res.json(updated);
});

router.delete("/:entity/:id", requireAuth, (req, res) => {
  const entity = validateEntity(String(req.params.entity));
  const id = String(req.params.id);
  if (!entity) {
    res.status(404).json({ error: `Unknown entity: ${String(req.params.entity)}` });
    return;
  }
  const mod = MODULE_ENTITY_MAP[entity] || "dashboard";
  if (!hasPermission(req.auth!.role, mod, "delete")) {
    res.status(403).json({ error: `Forbidden: cannot delete ${entity}` });
    return;
  }
  const deleted = db.softDelete(entity, req.auth!.organizationId, id, req.auth!.userId);
  if (!deleted) {
    res.status(404).json({ error: "Record not found" });
    return;
  }

  logAudit({
    organizationId: req.auth!.organizationId,
    actorId: req.auth!.userId,
    actorName: req.auth!.name,
    actorRole: req.auth!.role,
    action: "DELETE",
    entityType: entity,
    entityId: id,
    summary: `Deleted ${entity} record ${id}`,
    before: deleted as unknown as Record<string, unknown>,
  });

  hub.broadcast({
    type: "ENTITY_CHANGED",
    organizationId: req.auth!.organizationId,
    entityType: entity,
    entityId: id,
    operation: "DELETE",
    actorName: req.auth!.name,
    timestamp: new Date().toISOString(),
  });

  res.json({ ok: true, id });
});

export default router;
