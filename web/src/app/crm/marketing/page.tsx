"use client";
import React, { useState } from "react";
import { Plus, Zap } from "lucide-react";
import type { AutomationRule, Campaign, MessageTemplate, Segment } from "@shared/types";
import { useEntityData } from "@/hooks/useEntityData";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { DataTable, type ColumnDef } from "@/components/ui/DataTable";
import { Badge, statusTone } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Overlay";
import { formatCompact } from "@/lib/utils";

export default function MarketingPage() {
  const { organization, can } = useAuth();
  const { pushToast } = useSync();
  const cur = organization?.currency || "INR";

  const campaigns = useEntityData<Campaign>("campaigns");
  const segments = useEntityData<Segment>("segments");
  const templates = useEntityData<MessageTemplate>("templates");
  const rules = useEntityData<AutomationRule>("automationRules");

  const [tab, setTab] = useState<"campaigns" | "segments" | "templates" | "automation">("campaigns");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", channel: "EMAIL" as Campaign["channel"], segmentName: "Tier-1 Manufacturing Buyers", budget: 200000 });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await campaigns.createItem({
      ...form,
      status: "ACTIVE",
      spend: 0,
      sentCount: 0,
      openCount: 0,
      clickCount: 0,
      conversions: 0,
      attributedRevenue: 0,
      startDate: new Date().toISOString(),
      endDate: new Date(Date.now() + 30 * 86400000).toISOString(),
    });
    setOpen(false);
    setForm({ ...form, name: "" });
    pushToast("Campaign Launched", "Attribution tracker initialized.", "success");
  };

  const cols: ColumnDef<Campaign>[] = [
    { key: "name", label: "Campaign", render: (r) => <span className="font-semibold">{r.name}</span> },
    { key: "channel", label: "Channel", render: (r) => <Badge tone="sky">{r.channel}</Badge> },
    { key: "status", label: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "segmentName", label: "Segment" },
    { key: "spend", label: "Spend", align: "right", render: (r) => formatCompact(r.spend, cur) },
    { key: "attributedRevenue", label: "Attributed Rev", align: "right", render: (r) => formatCompact(r.attributedRevenue, cur) },
    {
      key: "roi",
      label: "ROI",
      align: "right",
      render: (r) => {
        const roi = r.spend > 0 ? Math.round(((r.attributedRevenue - r.spend) / r.spend) * 100) : 0;
        return <span className="font-semibold text-emerald-600 dark:text-emerald-400">{roi}%</span>;
      },
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Marketing &amp; Automation</h1>
          <p className="mt-1 text-sm text-slate-500">
            Campaign ROI attribution, dynamic contact segments, message templates, and trigger → condition → action rules.
          </p>
        </div>
        {can("marketing", "create") && (
          <button onClick={() => setOpen(true)} className="btn-primary py-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" /> Launch Campaign
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800">
        {(["campaigns", "segments", "templates", "automation"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`border-b-2 px-4 py-2 text-sm font-medium capitalize ${tab === t ? "border-indigo-600 text-indigo-600 dark:text-indigo-400" : "border-transparent text-slate-500"}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === "campaigns" && <DataTable title="Campaigns" data={campaigns.items} columns={cols} searchKeys={["name", "channel", "segmentName"]} />}

      {tab === "segments" && (
        <div className="grid gap-4 md:grid-cols-3">
          {segments.items.map((s) => (
            <div key={s.id} className="card-surface p-5">
              <div className="text-sm font-semibold">{s.name}</div>
              <div className="mt-1 rounded bg-slate-100 px-2 py-1 font-mono text-[11px] dark:bg-slate-800">{s.criteria}</div>
              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="font-bold text-indigo-600">{s.contactCount} contacts</span>
                <div className="flex gap-1">{s.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "templates" && (
        <div className="grid gap-4 md:grid-cols-2">
          {templates.items.map((t) => (
            <div key={t.id} className="card-surface p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">{t.name}</h3>
                <Badge tone="sky">{t.channel}</Badge>
              </div>
              {t.subject && <div className="mt-2 text-xs font-medium text-slate-500">Subject: {t.subject}</div>}
              <p className="mt-2 rounded-lg border bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950">{t.body}</p>
              <div className="mt-3 flex flex-wrap gap-1">{t.variables.map((v) => <Badge key={v} tone="purple">{`{{${v}}}`}</Badge>)}</div>
            </div>
          ))}
        </div>
      )}

      {tab === "automation" && (
        <div className="space-y-3">
          {rules.items.map((r) => (
            <div key={r.id} className="card-surface flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-amber-500" />
                  <span className="text-sm font-semibold">{r.name}</span>
                  <Badge tone={r.active ? "emerald" : "slate"}>{r.active ? "Active" : "Paused"}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                  <Badge tone="indigo">WHEN {r.trigger}</Badge>
                  <span>→</span>
                  <Badge tone="amber">IF {r.condition}</Badge>
                  <span>→</span>
                  <Badge tone="emerald">THEN {r.action}</Badge>
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="text-slate-500">{r.runsCount} runs</span>
                <button
                  onClick={() => void rules.updateItem(r.id, { active: !r.active })}
                  className="btn-secondary py-1 text-xs"
                >
                  {r.active ? "Pause" : "Enable"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Launch Marketing Campaign">
        <form onSubmit={handleCreate} className="space-y-3">
          <div><label className="mb-1 block text-xs font-medium">Campaign Name</label><input required className="input-base" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Channel</label>
              <select className="input-base" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value as Campaign["channel"] })}>
                {["EMAIL", "SMS", "WHATSAPP", "SOCIAL", "EVENT"].map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div><label className="mb-1 block text-xs font-medium">Budget ({cur})</label><input type="number" className="input-base" value={form.budget} onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })} /></div>
          </div>
          <div><label className="mb-1 block text-xs font-medium">Target Segment</label><input className="input-base" value={form.segmentName} onChange={(e) => setForm({ ...form, segmentName: e.target.value })} /></div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Launch</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
