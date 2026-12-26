import { v4 as uuid } from "uuid";
import { db } from "../db/store";
import type { AuditLog, NotificationItem, Role } from "../../../shared/types";
import { hub } from "../ws/hub";

interface LogAuditInput {
  organizationId: string;
  actorId: string;
  actorName: string;
  actorRole: Role;
  action: AuditLog["action"];
  entityType: string;
  entityId: string;
  summary: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  offlineTimestamp?: string | null;
  source?: AuditLog["source"];
}

export function logAudit(input: LogAuditInput): AuditLog {
  const entry: AuditLog = {
    id: `aud-${uuid().slice(0, 8)}`,
    organizationId: input.organizationId,
    actorId: input.actorId,
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    summary: input.summary,
    before: input.before ?? null,
    after: input.after ?? null,
    offlineTimestamp: input.offlineTimestamp ?? null,
    serverSyncTimestamp: new Date().toISOString(),
    source: input.source ?? (input.offlineTimestamp ? "OFFLINE_SYNC" : "ONLINE"),
  };
  db.raw.auditLogs.unshift(entry);
  db.schedulePersist();
  return entry;
}

export function pushNotification(input: {
  organizationId: string;
  title: string;
  message: string;
  category: NotificationItem["category"];
  link?: string;
  actorName?: string;
}): NotificationItem {
  const now = new Date().toISOString();
  const ntf: NotificationItem = {
    id: `ntf-${uuid().slice(0, 8)}`,
    organizationId: input.organizationId,
    createdAt: now,
    updatedAt: now,
    version: 1,
    title: input.title,
    message: input.message,
    category: input.category,
    read: false,
    link: input.link,
    actorName: input.actorName,
  };
  db.upsert("notifications", ntf);
  hub.broadcast({
    type: "NOTIFICATION",
    organizationId: input.organizationId,
    notification: ntf,
    timestamp: now,
  });
  return ntf;
}
