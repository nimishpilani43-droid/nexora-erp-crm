"use client";
import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, GitMerge, Server, Smartphone } from "lucide-react";
import { Drawer } from "@/components/ui/Overlay";
import { Badge } from "@/components/ui/Badge";
import { useSync } from "@/context/SyncContext";
import { formatDateTime } from "@/lib/utils";
import { apiFetch } from "@/lib/api";

export function ConflictDrawer() {
  const {
    conflicts,
    conflictDrawerOpen,
    setConflictDrawerOpen,
    resolveConflict,
    refreshConflicts,
    pushToast,
  } = useSync();
  const [selectedFields, setSelectedFields] = useState<Record<string, Record<string, "client" | "server">>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleResolve = async (
    id: string,
    mode: "KEEP_CLIENT" | "KEEP_SERVER" | "MERGE",
    clientData: Record<string, unknown>,
    serverData: Record<string, unknown>,
    fields: string[]
  ) => {
    setBusyId(id);
    try {
      let merged: Record<string, unknown> | undefined;
      if (mode === "MERGE") {
        merged = { ...serverData };
        const picks = selectedFields[id] || {};
        fields.forEach((f) => {
          merged![f] = picks[f] === "server" ? serverData[f] : clientData[f];
        });
      }
      await resolveConflict(id, mode, merged);
    } catch (err) {
      pushToast("Resolve Failed", err instanceof Error ? err.message : "Could not resolve conflict", "error");
    } finally {
      setBusyId(null);
    }
  };

  const simulateConflict = async () => {
    try {
      await apiFetch("/sync/simulate-conflict", {
        method: "POST",
        body: JSON.stringify({ entityType: "stockLevels" }),
      });
      await refreshConflicts();
      pushToast("Conflict Simulated", "Created a critical stock count conflict for review.", "warning");
    } catch (err) {
      pushToast("Error", err instanceof Error ? err.message : "Must be online to simulate", "error");
    }
  };

  return (
    <Drawer
      open={conflictDrawerOpen}
      onClose={() => setConflictDrawerOpen(false)}
      title="Sync Conflict Review"
      subtitle="Critical records (invoices, stock counts, deal stages) require manual resolution instead of silent overwrite."
      width="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>{conflicts.length}</strong> unresolved conflict{conflicts.length === 1 ? "" : "s"} awaiting review
            </span>
          </div>
          <button onClick={simulateConflict} className="btn-secondary py-1 text-xs">
            + Simulate Conflict
          </button>
        </div>

        {conflicts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-14 text-center">
            <CheckCircle2 className="mb-2 h-8 w-8 text-emerald-500" />
            <p className="text-sm font-medium">All records cleanly synchronized</p>
            <p className="mt-1 text-xs text-slate-500">Zero field conflicts detected between IndexedDB and server.</p>
          </div>
        ) : (
          conflicts.map((c) => {
            const fields = c.conflictingFields.length
              ? c.conflictingFields
              : Object.keys(c.clientData).filter(
                  (k) =>
                    !["id", "organizationId", "updatedAt", "createdAt", "version"].includes(k) &&
                    JSON.stringify(c.clientData[k]) !== JSON.stringify(c.serverData[k])
                );
            return (
              <div key={c.id} className="card-surface space-y-4 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">{c.recordLabel}</span>
                      <Badge tone="rose">{c.entityType}</Badge>
                      {c.critical && <Badge tone="amber">Critical</Badge>}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Detected {formatDateTime(c.detectedAt)} • Client v{c.clientVersion} vs Server v{c.serverVersion}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                      <tr>
                        <th className="px-3 py-2 text-left">Field</th>
                        <th className="px-3 py-2 text-left">
                          <span className="inline-flex items-center gap-1">
                            <Smartphone className="h-3 w-3 text-indigo-500" /> Offline / Client
                          </span>
                        </th>
                        <th className="px-3 py-2 text-left">
                          <span className="inline-flex items-center gap-1">
                            <Server className="h-3 w-3 text-emerald-500" /> Server Current
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {fields.map((f) => {
                        const pick = selectedFields[c.id]?.[f] || "client";
                        return (
                          <tr key={f}>
                            <td className="px-3 py-2 font-mono font-medium">{f}</td>
                            <td className="px-3 py-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedFields((prev) => ({
                                    ...prev,
                                    [c.id]: { ...(prev[c.id] || {}), [f]: "client" },
                                  }))
                                }
                                className={`w-full rounded border px-2 py-1 text-left ${
                                  pick === "client"
                                    ? "border-indigo-500 bg-indigo-50 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200"
                                    : "border-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
                                }`}
                              >
                                {String(c.clientData[f] ?? "—")}
                              </button>
                            </td>
                            <td className="px-3 py-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedFields((prev) => ({
                                    ...prev,
                                    [c.id]: { ...(prev[c.id] || {}), [f]: "server" },
                                  }))
                                }
                                className={`w-full rounded border px-2 py-1 text-left ${
                                  pick === "server"
                                    ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"
                                    : "border-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
                                }`}
                              >
                                {String(c.serverData[f] ?? "—")}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    disabled={busyId === c.id}
                    onClick={() => handleResolve(c.id, "KEEP_SERVER", c.clientData, c.serverData, fields)}
                    className="btn-secondary text-xs"
                  >
                    Keep Server
                  </button>
                  <button
                    disabled={busyId === c.id}
                    onClick={() => handleResolve(c.id, "MERGE", c.clientData, c.serverData, fields)}
                    className="btn-secondary border-indigo-300 text-xs text-indigo-700 dark:border-indigo-500/40 dark:text-indigo-300"
                  >
                    <GitMerge className="h-3.5 w-3.5" />
                    Apply Field Merge
                  </button>
                  <button
                    disabled={busyId === c.id}
                    onClick={() => handleResolve(c.id, "KEEP_CLIENT", c.clientData, c.serverData, fields)}
                    className="btn-primary text-xs"
                  >
                    Keep Client
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </Drawer>
  );
}
