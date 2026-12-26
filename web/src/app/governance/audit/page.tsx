"use client";
import React, { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import type { AuditLog } from "@shared/types";
import { apiFetch } from "@/lib/api";
import { useSync } from "@/context/SyncContext";
import { DataTable } from "@/components/ui/DataTable";
import { Badge } from "@/components/ui/Badge";
import { Drawer } from "@/components/ui/Overlay";
import { formatDateTime } from "@/lib/utils";

export default function AuditPage() {
  const { dataRevision } = useSync();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [selected, setSelected] = useState<AuditLog | null>(null);

  useEffect(() => {
    apiFetch<{ items: AuditLog[] }>("/governance/audit?limit=150")
      .then((r) => setLogs(r.items))
      .catch(() => {});
  }, [dataRevision]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <ShieldCheck className="h-6 w-6 text-indigo-500" /> Immutable Audit Trail
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Every create, update, approval, deletion, and conflict resolution—capturing original offline timestamp vs. server sync timestamp.
        </p>
      </div>

      <DataTable
        title="Audit Logs"
        data={logs}
        searchKeys={["actorName", "action", "entityType", "summary", "source"]}
        onRowClick={setSelected}
        columns={[
          { key: "serverSyncTimestamp", label: "Server Sync Time", render: (r) => <span className="text-xs">{formatDateTime(r.serverSyncTimestamp)}</span> },
          { key: "offlineTimestamp", label: "Offline Timestamp", render: (r) => r.offlineTimestamp ? <Badge tone="amber">{formatDateTime(r.offlineTimestamp)}</Badge> : <span className="text-xs text-slate-400">—</span> },
          { key: "actorName", label: "Actor", render: (r) => <div><div className="font-semibold text-xs">{r.actorName}</div><div className="text-[11px] text-slate-400">{r.actorRole}</div></div> },
          { key: "action", label: "Action", render: (r) => <Badge tone={r.action === "DELETE" ? "rose" : r.action === "APPROVE" || r.action === "CONVERT" ? "emerald" : "indigo"}>{r.action}</Badge> },
          { key: "source", label: "Source", render: (r) => <Badge tone={r.source === "OFFLINE_SYNC" ? "sky" : "slate"}>{r.source}</Badge> },
          { key: "entityType", label: "Entity", render: (r) => <span className="font-mono text-xs">{r.entityType}</span> },
          { key: "summary", label: "Summary", render: (r) => <span className="text-xs">{r.summary}</span> },
        ]}
      />

      <Drawer open={Boolean(selected)} onClose={() => setSelected(null)} title="Audit Event Diff Inspector" subtitle={selected?.id}>
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl border p-3 dark:border-slate-800">
              <div><div className="text-slate-400">Actor</div><div className="font-semibold">{selected.actorName} ({selected.actorRole})</div></div>
              <div><div className="text-slate-400">Source</div><div className="font-semibold">{selected.source}</div></div>
              <div><div className="text-slate-400">Offline Timestamp</div><div>{selected.offlineTimestamp ? formatDateTime(selected.offlineTimestamp) : "N/A (Online)"}</div></div>
              <div><div className="text-slate-400">Server Sync Time</div><div>{formatDateTime(selected.serverSyncTimestamp)}</div></div>
            </div>
            <div><div className="mb-1 font-semibold">Summary</div><p className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950">{selected.summary}</p></div>
            <div>
              <div className="mb-1 font-semibold text-rose-600">Before Snapshot</div>
              <pre className="max-h-56 overflow-auto rounded-lg bg-slate-950 p-3 text-[11px] text-slate-200">{JSON.stringify(selected.before, null, 2) || "null"}</pre>
            </div>
            <div>
              <div className="mb-1 font-semibold text-emerald-600">After Snapshot</div>
              <pre className="max-h-56 overflow-auto rounded-lg bg-slate-950 p-3 text-[11px] text-slate-200">{JSON.stringify(selected.after, null, 2) || "null"}</pre>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
