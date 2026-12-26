"use client";
import React, { useState } from "react";
import { AlertTriangle, BookOpen, MessageSquare, Plus } from "lucide-react";
import type { KbArticle, Ticket } from "@shared/types";
import { useEntityData } from "@/hooks/useEntityData";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { DataTable, type ColumnDef } from "@/components/ui/DataTable";
import { Badge, statusTone } from "@/components/ui/Badge";
import { Drawer, Modal } from "@/components/ui/Overlay";
import { formatDateTime, genId } from "@/lib/utils";

const CANNED_RESPONSES = [
  "Thank you for reaching out! We have escalated this to our engineering team and will update within 2 hours.",
  "Your offline sync queue will automatically flush once the device reconnects. Please try tapping Force Sync.",
  "Attached is your GST-compliant invoice breakdown showing CGST/SGST and IGST totals.",
];

export default function SupportPage() {
  const { user, can } = useAuth();
  const { pushToast } = useSync();
  const tickets = useEntityData<Ticket>("tickets");
  const kb = useEntityData<KbArticle>("kbArticles");

  const [tab, setTab] = useState<"queue" | "kb">("queue");
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [reply, setReply] = useState("");
  const [internal, setInternal] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    subject: "",
    description: "",
    customerName: "",
    customerEmail: "",
    channel: "EMAIL" as Ticket["channel"],
    priority: "HIGH" as Ticket["priority"],
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await tickets.createItem({
      ...form,
      ticketNumber: `TKT-2026-${902 + tickets.items.length}`,
      status: "OPEN",
      slaDueAt: new Date(Date.now() + 8 * 3600000).toISOString(),
      slaBreached: false,
      tags: [form.channel],
      comments: [],
    });
    setCreateOpen(false);
    setForm({ subject: "", description: "", customerName: "", customerEmail: "", channel: "EMAIL", priority: "HIGH" });
    pushToast("Ticket Created", "SLA timer started (works offline).", "success");
  };

  const addComment = async () => {
    if (!selected || !reply.trim()) return;
    const updated = await tickets.updateItem(selected.id, {
      comments: [
        ...(selected.comments || []),
        {
          id: genId("tc"),
          authorId: user?.id || "usr-support",
          authorName: user?.name || "Support",
          body: reply.trim(),
          internal,
          createdAt: new Date().toISOString(),
        },
      ],
      status: internal ? selected.status : "IN_PROGRESS",
    });
    if (updated) setSelected(updated);
    setReply("");
    pushToast(internal ? "Internal Note Saved" : "Reply Sent", "Updated ticket thread.", "success");
  };

  const columns: ColumnDef<Ticket>[] = [
    { key: "ticketNumber", label: "Ticket #", render: (r) => <span className="font-mono font-semibold">{r.ticketNumber}</span> },
    { key: "subject", label: "Subject", render: (r) => <span className="font-medium">{r.subject}</span> },
    { key: "customerName", label: "Customer" },
    { key: "channel", label: "Channel", render: (r) => <Badge tone="sky">{r.channel}</Badge> },
    { key: "priority", label: "Priority", render: (r) => <Badge tone={statusTone(r.priority)}>{r.priority}</Badge> },
    { key: "status", label: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status.replace("_", " ")}</Badge> },
    {
      key: "slaDueAt",
      label: "SLA Status",
      render: (r) =>
        r.slaBreached ? (
          <Badge tone="rose"><AlertTriangle className="h-3 w-3" /> BREACHED</Badge>
        ) : (
          <span className="text-xs text-slate-500">Due {formatDateTime(r.slaDueAt)}</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Customer Support &amp; Ticketing</h1>
          <p className="mt-1 text-sm text-slate-500">
            Omnichannel queue, SLA breach alerts, canned responses, internal notes, and knowledge base.
          </p>
        </div>
        {can("support", "create") && (
          <button onClick={() => setCreateOpen(true)} className="btn-primary py-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" /> New Ticket
          </button>
        )}
      </div>

      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800">
        <button onClick={() => setTab("queue")} className={`border-b-2 px-4 py-2 text-sm font-medium ${tab === "queue" ? "border-indigo-600 text-indigo-600 dark:text-indigo-400" : "border-transparent text-slate-500"}`}>
          Ticket Queue ({tickets.items.length})
        </button>
        <button onClick={() => setTab("kb")} className={`border-b-2 px-4 py-2 text-sm font-medium ${tab === "kb" ? "border-indigo-600 text-indigo-600 dark:text-indigo-400" : "border-transparent text-slate-500"}`}>
          Knowledge Base ({kb.items.length})
        </button>
      </div>

      {tab === "queue" ? (
        <DataTable title="Support Tickets" data={tickets.items} columns={columns} searchKeys={["ticketNumber", "subject", "customerName", "channel", "priority"]} onRowClick={setSelected} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {kb.items.map((a) => (
            <div key={a.id} className="card-surface p-5">
              <div className="flex items-center justify-between">
                <Badge tone="indigo"><BookOpen className="h-3 w-3" /> {a.category}</Badge>
                <span className="text-[11px] text-slate-400">{a.views} views • {a.helpful} helpful</span>
              </div>
              <h3 className="mt-3 text-base font-semibold">{a.title}</h3>
              <p className="mt-1 text-xs text-slate-500">{a.summary}</p>
              <p className="mt-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">{a.content}</p>
            </div>
          ))}
        </div>
      )}

      <Drawer open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.ticketNumber || ""} subtitle={selected?.subject}>
        {selected && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <Badge tone={statusTone(selected.priority)}>{selected.priority}</Badge>
              <Badge tone={statusTone(selected.status)}>{selected.status}</Badge>
              <Badge tone="sky">{selected.channel}</Badge>
              {selected.slaBreached && <Badge tone="rose">SLA Breached</Badge>}
            </div>
            <p className="rounded-lg border bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950">{selected.description}</p>

            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase text-slate-400">Conversation Thread</div>
              {(selected.comments || []).length === 0 ? (
                <p className="text-xs text-slate-400">No replies yet.</p>
              ) : (
                selected.comments.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-lg border p-3 text-xs ${
                      c.internal
                        ? "border-amber-300 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10"
                        : "border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{c.authorName} {c.internal && <Badge tone="amber">Internal Note</Badge>}</span>
                      <span className="text-[11px] text-slate-400">{formatDateTime(c.createdAt)}</span>
                    </div>
                    <p className="mt-1">{c.body}</p>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2 border-t pt-4 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold"><MessageSquare className="h-3.5 w-3.5" /> Reply / Canned Response</span>
                <label className="flex items-center gap-1.5 text-xs text-slate-500">
                  <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
                  Internal Note
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CANNED_RESPONSES.map((cr, idx) => (
                  <button key={idx} onClick={() => setReply(cr)} className="rounded border border-slate-300 px-2 py-1 text-[11px] hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                    Macro #{idx + 1}
                  </button>
                ))}
              </div>
              <textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} className="input-base text-xs" placeholder="Type message or click a canned macro..." />
              <div className="flex justify-between">
                <button
                  onClick={async () => {
                    const u = await tickets.updateItem(selected.id, { status: "RESOLVED", slaBreached: false });
                    if (u) setSelected(u);
                  }}
                  className="btn-secondary text-xs"
                >
                  Mark Resolved
                </button>
                <button onClick={() => void addComment()} className="btn-primary text-xs">
                  {internal ? "Save Internal Note" : "Send Reply"}
                </button>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Support Ticket">
        <form onSubmit={handleCreate} className="space-y-3">
          <div><label className="mb-1 block text-xs font-medium">Subject</label><input required className="input-base" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-xs font-medium">Customer</label><input required className="input-base" value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} /></div>
            <div><label className="mb-1 block text-xs font-medium">Email</label><input required type="email" className="input-base" value={form.customerEmail} onChange={(e) => setForm({ ...form, customerEmail: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Channel</label>
              <select className="input-base" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value as Ticket["channel"] })}>
                {["EMAIL", "WEB", "PHONE", "WHATSAPP", "CHAT"].map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Priority</label>
              <select className="input-base" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Ticket["priority"] })}>
                {["LOW", "MEDIUM", "HIGH", "URGENT"].map((p) => <option key={p}>{p}</option>)}
              </select>
            </div>
          </div>
          <div><label className="mb-1 block text-xs font-medium">Description</label><textarea rows={3} required className="input-base" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Ticket</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
