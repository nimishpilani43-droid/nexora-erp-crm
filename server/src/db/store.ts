import fs from "node:fs";
import path from "node:path";
import { config } from "../config";
import { createSeedDatabase } from "./seedData";
import type { DatabaseSchema } from "./types";
import type { BaseEntity, EntityType } from "../../../shared/types";

class LocalDatabase {
  private data: DatabaseSchema;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.data = this.load();
  }

  private load(): DatabaseSchema {
    try {
      if (fs.existsSync(config.dataFile)) {
        const raw = fs.readFileSync(config.dataFile, "utf-8");
        const parsed = JSON.parse(raw) as DatabaseSchema;
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.organizations)) {
          return parsed;
        }
      }
    } catch (err) {
      console.warn("[db] Failed reading existing data file, seeding fresh DB:", err);
    }
    const seed = createSeedDatabase();
    this.persistSync(seed);
    return seed;
  }

  private persistSync(snapshot: DatabaseSchema): void {
    const dir = path.dirname(config.dataFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${config.dataFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 2), "utf-8");
    fs.renameSync(tmp, config.dataFile);
  }

  public schedulePersist(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        this.persistSync(this.data);
      } catch (err) {
        console.error("[db] Persist error:", err);
      }
    }, 150);
  }

  public get raw(): DatabaseSchema {
    return this.data;
  }

  public collection(entity: EntityType): BaseEntity[] {
    return (this.data as unknown as Record<string, BaseEntity[]>)[entity] || [];
  }

  public list(entity: EntityType, organizationId: string, includeDeleted = false): BaseEntity[] {
    return this.collection(entity).filter(
      (r) => r.organizationId === organizationId && (includeDeleted || !r.deletedAt)
    );
  }

  public findById(entity: EntityType, organizationId: string, id: string): BaseEntity | undefined {
    return this.collection(entity).find((r) => r.organizationId === organizationId && r.id === id);
  }

  public upsert(entity: EntityType, record: BaseEntity): BaseEntity {
    const col = this.collection(entity);
    const idx = col.findIndex((r) => r.id === record.id);
    if (idx >= 0) {
      col[idx] = record;
    } else {
      col.unshift(record);
    }
    this.schedulePersist();
    return record;
  }

  public softDelete(entity: EntityType, organizationId: string, id: string, actorId: string): BaseEntity | null {
    const existing = this.findById(entity, organizationId, id);
    if (!existing) return null;
    const now = new Date().toISOString();
    existing.deletedAt = now;
    existing.updatedAt = now;
    existing.updatedBy = actorId;
    existing.version = (existing.version || 1) + 1;
    this.schedulePersist();
    return existing;
  }

  public resetSeed(): void {
    this.data = createSeedDatabase();
    this.persistSync(this.data);
  }
}

export const db = new LocalDatabase();
