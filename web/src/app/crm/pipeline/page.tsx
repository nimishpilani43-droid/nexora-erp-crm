"use client";
import React, { useMemo, useState } from "react";
import { Calendar, Kanban, List, Plus } from "lucide-react";
import type { DealStage, Opportunity } from "@shared/types";
import { useEntityData } from "@/hooks/useEntityData";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { Badge, statusTone } from "@/components/ui/Badge";
import { DataTable, type ColumnDef } from "@/components/ui/DataTable";
import { Modal } from "@/components/ui/Overlay";
import { formatCompact, formatDate } from "@/lib/utils";

const STAGES: { key: DealStage; label: string; prob: number }[] = [
  { key: "DISCOVERY", label: "Discovery", prob: 20 },
  { key: "QUALIFIED", label: "Qualified", prob: 40 },
  { key: "PROPOSAL", label: "Proposal", prob: 60 },
  { key: "NEGOTIATION", label: "Negotiation", prob: 80 },
  { key: "CLOSED_WON", label: "Closed Won", prob: 100 },
  { key: "CLOSED_LOST", label: "Closed Lost", prob: 0 },
];

export default function PipelinePage() {
  const { user, organization, can } = useAuth();
  const { pushToast } = useSync();
  const opps = useEntityData<Opportunity>("opportunities");
  const cur = organization?.currency || "INR";

  const [view, setView] = useState<"kanban" | "list">("kanban");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    companyName: "",
    contactName: "",
    stage: "DISCOVERY" as DealStage,
    value: 500000,
    probability: 20,
    expectedCloseDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    nextFollowUp: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
  });

  const totals = useMemo(() => {
    const open = opps.items.filter((o) => !["CLOSED_WON", "CLOSED_LOST"].includes(o.stage));
    return {
      total: open.reduce((s, o) => s + o.value, 0),
      weighted: open.reduce((s, o) => s + o.value * (o.probability / 100), 0),
      won: opps.items.filter((o) => o.stage === "CLOSED_WON").reduce((s, o) => s + o.value, 0),
    };
  }, [opps.items]);

  const moveStage = async (id: string, stage: DealStage) => {
    const meta = STAGES.find((s) => s.key === stage);
    await opps.updateItem(id, { stage, probability: meta?.prob ?? 50 });
    pushToast("Deal Stage Updated", `Moved deal to ${meta?.label}.`, "success");
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await opps.createItem({
      ...form,
      currency: cur,
      ownerId: user?.id || "usr-sales",
    });
    setCreateOpen(false);
    setForm({ ...form, title: "", companyName: "", contactName: "" });
    pushToast("Opportunity Added", "Forecast recalculated automatically.", "success");
  };

  const columns: ColumnDef<Opportunity>[] = [
    { key: "title", label: "Deal Title", render: (r) => <span className="font-semibold">{r.title}</span> },
    { key: "companyName", label: "Company" },
    { key: "stage", label: "Stage", render: (r) => <Badge tone={statusTone(r.stage)}>{r.stage.replace("_", " ")}</Badge> },
    { key: "value", label: "Value", align: "right", render: (r) => formatCompact(r.value, r.currency) },
    { key: "probability", label: "Prob %", align: "center", render: (r) => `${r.probability}%` },
    { key: "expectedCloseDate", label: "Close Date", render: (r) => formatDate(r.expectedCloseDate) },
    { key: "winLossReason", label: "Win/Loss Note", render: (r) => r.winLossReason || "—" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sales Pipeline &amp; Opportunities</h1>
          <p className="mt-1 text-sm text-slate-500">
            Drag-and-drop Kanban board, weighted revenue forecasting, win/loss tracking, and follow-up reminders.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            <button onClick={() => setView("kanban")} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${view === "kanban" ? "bg-indigo-600 text-white" : "text-slate-600 dark:text-slate-300"}`}>
              <Kanban className="h-3.5 w-3.5" /> Board
            </button>
            <button onClick={() => setView("list")} className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${view === "list" ? "bg-indigo-600 text-white" : "text-slate-600 dark:text-slate-300"}`}>
              <List className="h-3.5 w-3.5" /> List
            </button>
          </div>
          {can("pipeline", "create") && (
            <button onClick={() => setCreateOpen(true)} className="btn-primary py-1.5 text-xs">
              <Plus className="h-3.5 w-3.5" /> New Opportunity
            </button>
          )}
        </div>
      </div>

      {/* Forecast Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card-surface p-4"><div className="text-xs text-slate-500">Open Pipeline</div><div className="mt-1 text-xl font-bold">{formatCompact(totals.total, cur)}</div></div>
        <div className="card-surface p-4"><div className="text-xs text-slate-500">Weighted Revenue Forecast</div><div className="mt-1 text-xl font-bold text-indigo-600 dark:text-indigo-400">{formatCompact(totals.weighted, cur)}</div></div>
        <div className="card-surface p-4"><div className="text-xs text-slate-500">Closed Won</div><div className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400">{formatCompact(totals.won, cur)}</div></div>
      </div>

      {view === "kanban" ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {STAGES.map((stage) => {
            const stageDeals = opps.items.filter((o) => o.stage === stage.key);
            const stageSum = stageDeals.reduce((s, o) => s + o.value, 0);
            return (
              <div
                key={stage.key}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggingId) void moveStage(draggingId, stage.key);
                  setDraggingId(null);
                }}
                className="flex w-72 shrink-0 flex-col rounded-xl border border-slate-200 bg-slate-100/70 p-3 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold">{stage.label}</div>
                    <div className="text-[11px] text-slate-500">{stageDeals.length} deal(s) • {formatCompact(stageSum, cur)}</div>
                  </div>
                  <Badge tone={statusTone(stage.key)}>{stage.prob}%</Badge>
                </div>
                <div className="space-y-2.5 min-h-[120px]">
                  {stageDeals.map((deal) => (
                    <div
                      key={deal.id}
                      draggable
                      onDragStart={() => setDraggingId(deal.id)}
                      className="cursor-grab rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-indigo-400 active:cursor-grabbing dark:border-slate-800 dark:bg-slate-950"
                    >
                      <div className="text-sm font-semibold leading-snug">{deal.title}</div>
                      <div className="mt-1 text-xs text-slate-500">{deal.companyName}</div>
                      <div className="mt-2.5 flex items-center justify-between text-xs">
                        <span className="font-bold text-indigo-600 dark:text-indigo-400">{formatCompact(deal.value, deal.currency)}</span>
                        <span className="text-[11px] text-slate-400">Weighted: {formatCompact(deal.value * (deal.probability / 100), deal.currency)}</span>
                      </div>
                      {deal.nextFollowUp && (
                        <div className="mt-2 flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
                          <Calendar className="h-3 w-3" /> Follow-up: {formatDate(deal.nextFollowUp)}
                        </div>
                      )}
                      {deal.winLossReason && (
                        <div className="mt-1.5 text-[11px] italic text-slate-400">{deal.winLossReason}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <DataTable
          title="Opportunities"
          data={opps.items}
          columns={columns}
          searchKeys={["title", "companyName", "stage", "contactName"]}
        />
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Opportunity">
        <form onSubmit={handleCreate} className="space-y-3">
          <div><label className="mb-1 block text-xs font-medium">Deal Title</label><input required className="input-base" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-xs font-medium">Company</label><input required className="input-base" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></div>
            <div><label className="mb-1 block text-xs font-medium">Primary Contact</label><input required className="input-base" value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div><label className="mb-1 block text-xs font-medium">Value ({cur})</label><input type="number" required className="input-base" value={form.value} onChange={(e) => setForm({ ...form, value: Number(e.target.value) })} /></div>
            <div>
              <label className="mb-1 block text-xs font-medium">Stage</label>
              <select className="input-base" value={form.stage} onChange={(e) => {
                const st = e.target.value as DealStage;
                setForm({ ...form, stage: st, probability: STAGES.find((s) => s.key === st)?.prob ?? 50 });
              }}>
                {STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </div>
            <div><label className="mb-1 block text-xs font-medium">Close Date</label><input type="date" className="input-base" value={form.expectedCloseDate} onChange={(e) => setForm({ ...form, expectedCloseDate: e.target.value })} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Add to Pipeline</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
