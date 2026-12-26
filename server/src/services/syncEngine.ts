import { v4 as uuid } from "uuid";
import { db } from "../db/store";
import {
  CRITICAL_CONFLICT_ENTITIES,
  type BaseEntity,
  type ConflictRecord,
  type EntityType,
  type Role,
  type SyncMutation,
} from "../../../shared/types";
import { logAudit, pushNotification } from "./auditService";
import { hub } from "../ws/hub";

export interface SyncBatchResult {
  acked: string[];
  merged: { mutationId: string; entityType: EntityType; entityId: string; mergedFields: string[] }[];
  conflicts: ConflictRecord[];
  errors: { mutationId: string; error: string }[];
  serverTimestamp: string;
}

function getRecordLabel(entityType: EntityType, data: Record<string, unknown>, id: string): string {
  const candidate =
    data.invoiceNumber ||
    data.quoteNumber ||
    data.orderNumber ||
    data.poNumber ||
    data.ticketNumber ||
    data.sku ||
    data.title ||
    data.name ||
    (data.firstName ? `${data.firstName} ${data.lastName || ""}`.trim() : null);
  return candidate ? `${String(candidate)}` : `${entityType}:${id}`;
}

export function processSyncBatch(
  organizationId: string,
  actor: { userId: string; name: string; role: Role },
  mutations: SyncMutation[]
): SyncBatchResult {
  const result: SyncBatchResult = {
    acked: [],
    merged: [],
    conflicts: [],
    errors: [],
    serverTimestamp: new Date().toISOString(),
  };

  for (const mut of mutations) {
    try {
      // Idempotency check
      if (db.raw.processedMutations.includes(mut.mutationId)) {
        result.acked.push(mut.mutationId);
        continue;
      }

      const entityType = mut.entityType;
      const existing = db.findById(entityType, organizationId, mut.entityId);
      const now = new Date().toISOString();

      if (mut.operation === "DELETE") {
        if (existing) {
          db.softDelete(entityType, organizationId, mut.entityId, actor.userId);
          logAudit({
            organizationId,
            actorId: actor.userId,
            actorName: actor.name,
            actorRole: actor.role,
            action: "DELETE",
            entityType,
            entityId: mut.entityId,
            summary: `Offline delete synced for ${getRecordLabel(entityType, existing as unknown as Record<string, unknown>, mut.entityId)}`,
            before: existing as unknown as Record<string, unknown>,
            after: null,
            offlineTimestamp: mut.clientTimestamp,
            source: "OFFLINE_SYNC",
          });
          hub.broadcast({
            type: "ENTITY_CHANGED",
            organizationId,
            entityType,
            entityId: mut.entityId,
            operation: "DELETE",
            actorName: actor.name,
            timestamp: now,
          });
        }
        db.raw.processedMutations.push(mut.mutationId);
        result.acked.push(mut.mutationId);
        continue;
      }

      if (mut.operation === "CREATE" || !existing) {
        const record: BaseEntity = {
          ...mut.payload,
          id: mut.entityId || uuid(),
          organizationId,
          createdAt: (mut.payload.createdAt as string) || mut.clientTimestamp || now,
          updatedAt: now,
          createdBy: actor.userId,
          updatedBy: actor.userId,
          version: 1,
          deletedAt: null,
        } as BaseEntity;
        db.upsert(entityType, record);
        db.raw.processedMutations.push(mut.mutationId);
        result.acked.push(mut.mutationId);

        logAudit({
          organizationId,
          actorId: actor.userId,
          actorName: actor.name,
          actorRole: actor.role,
          action: "CREATE",
          entityType,
          entityId: record.id,
          summary: `Offline create synced: ${getRecordLabel(entityType, record as unknown as Record<string, unknown>, record.id)}`,
          before: null,
          after: record as unknown as Record<string, unknown>,
          offlineTimestamp: mut.clientTimestamp,
          source: "OFFLINE_SYNC",
        });

        hub.broadcast({
          type: "ENTITY_CHANGED",
          organizationId,
          entityType,
          entityId: record.id,
          operation: "CREATE",
          data: record as unknown as Record<string, unknown>,
          actorName: actor.name,
          timestamp: now,
        });
        continue;
      }

      // UPDATE with version check + field-level merge + critical conflict detection
      const serverObj = existing as unknown as Record<string, unknown>;
      const isStale = (existing.version || 1) > (mut.baseVersion || 0);
      const changedFields = (mut.changedFields || Object.keys(mut.payload)).filter(
        (f) => !["id", "organizationId", "version", "updatedAt", "createdAt", "updatedBy", "createdBy"].includes(f)
      );

      if (isStale) {
        const conflictingFields = changedFields.filter((field) => {
          const clientVal = JSON.stringify(mut.payload[field]);
          const serverVal = JSON.stringify(serverObj[field]);
          return clientVal !== undefined && clientVal !== serverVal;
        });

        const isCritical = CRITICAL_CONFLICT_ENTITIES.includes(entityType);

        if (isCritical && conflictingFields.length > 0) {
          const conflict: ConflictRecord = {
            id: `cnf-${uuid().slice(0, 8)}`,
            organizationId,
            entityType,
            entityId: existing.id,
            recordLabel: getRecordLabel(entityType, serverObj, existing.id),
            critical: true,
            clientVersion: mut.baseVersion,
            serverVersion: existing.version,
            clientData: { ...serverObj, ...mut.payload },
            serverData: { ...serverObj },
            conflictingFields,
            detectedAt: now,
            resolved: false,
          };
          db.raw.conflicts.unshift(conflict);
          db.raw.processedMutations.push(mut.mutationId);
          db.schedulePersist();
          result.conflicts.push(conflict);

          pushNotification({
            organizationId,
            title: `Sync Conflict: ${conflict.recordLabel}`,
            message: `Concurrent edit detected on ${conflictingFields.join(", ")}. Review in Conflict Drawer.`,
            category: "SYNC",
            actorName: actor.name,
          });
          hub.broadcast({
            type: "CONFLICT_DETECTED",
            organizationId,
            entityType,
            entityId: existing.id,
            data: conflict as unknown as Record<string, unknown>,
            timestamp: now,
          });
          continue;
        }

        // Non-critical record: field-level Last-Write-Wins merge
        const serverNewer = new Date(existing.updatedAt).getTime() > new Date(mut.clientTimestamp).getTime();
        const merged: Record<string, unknown> = { ...serverObj };
        const appliedFields: string[] = [];
        for (const f of changedFields) {
          if (!serverNewer || conflictingFields.includes(f)) {
            if (mut.payload[f] !== undefined) {
              merged[f] = mut.payload[f];
              appliedFields.push(f);
            }
          }
        }
        merged.version = (existing.version || 1) + 1;
        merged.updatedAt = now;
        merged.updatedBy = actor.userId;
        db.upsert(entityType, merged as unknown as BaseEntity);
        db.raw.processedMutations.push(mut.mutationId);
        result.acked.push(mut.mutationId);
        result.merged.push({
          mutationId: mut.mutationId,
          entityType,
          entityId: existing.id,
          mergedFields: appliedFields,
        });

        logAudit({
          organizationId,
          actorId: actor.userId,
          actorName: actor.name,
          actorRole: actor.role,
          action: "SYNC",
          entityType,
          entityId: existing.id,
          summary: `Auto-merged (${appliedFields.join(", ") || "no-op"}) on ${getRecordLabel(entityType, merged, existing.id)}`,
          before: serverObj,
          after: merged,
          offlineTimestamp: mut.clientTimestamp,
          source: "OFFLINE_SYNC",
        });

        hub.broadcast({
          type: "ENTITY_CHANGED",
          organizationId,
          entityType,
          entityId: existing.id,
          operation: "UPDATE",
          data: merged,
          actorName: actor.name,
          timestamp: now,
        });
        continue;
      }

      // Clean update (no concurrent modification)
      const updated: Record<string, unknown> = {
        ...serverObj,
        ...mut.payload,
        id: existing.id,
        organizationId,
        version: (existing.version || 1) + 1,
        updatedAt: now,
        updatedBy: actor.userId,
      };
      db.upsert(entityType, updated as unknown as BaseEntity);
      db.raw.processedMutations.push(mut.mutationId);
      result.acked.push(mut.mutationId);

      logAudit({
        organizationId,
        actorId: actor.userId,
        actorName: actor.name,
        actorRole: actor.role,
        action: "UPDATE",
        entityType,
        entityId: existing.id,
        summary: `Offline update synced on ${getRecordLabel(entityType, updated, existing.id)}`,
        before: serverObj,
        after: updated,
        offlineTimestamp: mut.clientTimestamp,
        source: "OFFLINE_SYNC",
      });

      hub.broadcast({
        type: "ENTITY_CHANGED",
        organizationId,
        entityType,
        entityId: existing.id,
        operation: "UPDATE",
        data: updated,
        actorName: actor.name,
        timestamp: now,
      });
    } catch (err) {
      result.errors.push({
        mutationId: mut.mutationId,
        error: err instanceof Error ? err.message : "Unknown sync error",
      });
    }
  }

  db.schedulePersist();
  return result;
}

export function resolveConflict(
  organizationId: string,
  conflictId: string,
  resolution: "KEEP_CLIENT" | "KEEP_SERVER" | "MERGE",
  mergedData: Record<string, unknown> | undefined,
  actor: { userId: string; name: string; role: Role }
): { conflict: ConflictRecord; record?: BaseEntity } | null {
  const conflict = db.raw.conflicts.find(
    (c) => c.id === conflictId && c.organizationId === organizationId
  );
  if (!conflict) return null;

  const now = new Date().toISOString();
  const current = db.findById(conflict.entityType, organizationId, conflict.entityId);
  let finalRecord: BaseEntity | undefined = current;

  if (resolution === "KEEP_CLIENT" || resolution === "MERGE") {
    const chosen = resolution === "KEEP_CLIENT" ? conflict.clientData : mergedData || conflict.clientData;
    finalRecord = {
      ...(current || {}),
      ...chosen,
      id: conflict.entityId,
      organizationId,
      version: ((current?.version || conflict.serverVersion || 1) + 1),
      updatedAt: now,
      updatedBy: actor.userId,
    } as BaseEntity;
    db.upsert(conflict.entityType, finalRecord);
    hub.broadcast({
      type: "ENTITY_CHANGED",
      organizationId,
      entityType: conflict.entityType,
      entityId: finalRecord.id,
      operation: "UPDATE",
      data: finalRecord as unknown as Record<string, unknown>,
      actorName: actor.name,
      timestamp: now,
    });
  }

  conflict.resolved = true;
  conflict.resolution = resolution;
  conflict.resolvedBy = actor.name;
  conflict.resolvedAt = now;
  db.schedulePersist();

  logAudit({
    organizationId,
    actorId: actor.userId,
    actorName: actor.name,
    actorRole: actor.role,
    action: "CONFLICT_RESOLVED",
    entityType: conflict.entityType,
    entityId: conflict.entityId,
    summary: `Resolved conflict on ${conflict.recordLabel} using ${resolution}`,
    before: conflict.serverData,
    after: finalRecord as unknown as Record<string, unknown>,
    source: "ONLINE",
  });

  return { conflict, record: finalRecord };
}
