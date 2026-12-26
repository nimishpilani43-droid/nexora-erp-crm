"use client";
import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Building2,
  Paperclip,
  PhoneCall,
  Plus,
  Upload,
} from "lucide-react";
import type { Company, Contact } from "@shared/types";
import { useEntityData } from "@/hooks/useEntityData";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { DataTable, type ColumnDef } from "@/components/ui/DataTable";
import { Badge, statusTone } from "@/components/ui/Badge";
import { Drawer, Modal } from "@/components/ui/Overlay";
import { formatCompact, formatDateTime, genId } from "@/lib/utils";
import { parseCsvFile } from "@/lib/offline/csvPdf";

export default function ContactsPage() {
  const { user, organization, can } = useAuth();
  const { pushToast } = useSync();
  const contacts = useEntityData<Contact>("contacts");
  const companies = useEntityData<Company>("companies");

  const [tab, setTab] = useState<"contacts" | "companies">("contacts");
  const [selected, setSelected] = useState<Contact | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [callNote, setCallNote] = useState("");
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    title: "",
    companyName: "",
    lifecycle: "LEAD" as Contact["lifecycle"],
    leadScore: 65,
    source: "Manual",
    tags: "Enterprise",
  });

  // Duplicate detection by email
  const duplicateEmails = useMemo(() => {
    const counts = new Map<string, number>();
    contacts.items.forEach((c) => {
      const k = (c.email || "").toLowerCase();
      if (k) counts.set(k, (counts.get(k) || 0) + 1);
    });
    return new Set(Array.from(counts.entries()).filter(([, n]) => n > 1).map(([k]) => k));
  }, [contacts.items]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await contacts.createItem({
      ...form,
      ownerId: user?.id || "usr-sales",
      tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
      customFields: { Region: "India" },
      interactions: [],
      attachments: [],
    });
    setCreateOpen(false);
    setForm({ firstName: "", lastName: "", email: "", phone: "", title: "", companyName: "", lifecycle: "LEAD", leadScore: 65, source: "Manual", tags: "Enterprise" });
    pushToast("Contact Created", "Synced to server or queued in offline Outbox.", "success");
  };

  const handleLogInteraction = async (type: "CALL" | "EMAIL" | "MEETING" | "NOTE") => {
    if (!selected || !callNote.trim()) return;
    const item = {
      id: genId("int"),
      type,
      summary: callNote.trim(),
      by: user?.name || "Agent",
      at: new Date().toISOString(),
    };
    const updated = await contacts.updateItem(selected.id, {
      interactions: [item, ...(selected.interactions || [])],
      leadScore: Math.min(100, (selected.leadScore || 50) + (type === "MEETING" ? 8 : 3)),
    });
    if (updated) setSelected(updated);
    setCallNote("");
    pushToast(`${type} Logged`, "Added to Customer 360° timeline.", "success");
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const rows = await parseCsvFile(file);
    for (const r of rows.slice(0, 25)) {
      await contacts.createItem({
        firstName: r.firstName || r.name?.split(" ")[0] || "Imported",
        lastName: r.lastName || r.name?.split(" ").slice(1).join(" ") || "Lead",
        email: r.email || `lead-${Date.now()}@example.com`,
        phone: r.phone || "",
        title: r.title || "Contact",
        companyName: r.companyName || r.company || "Unknown Co",
        lifecycle: "LEAD",
        leadScore: Number(r.leadScore) || 50,
        source: "CSV Import",
        ownerId: user?.id || "usr-sales",
        tags: ["Imported"],
        customFields: {},
        interactions: [],
        attachments: [],
      });
    }
    pushToast("CSV Imported", `Processed ${Math.min(rows.length, 25)} contact row(s).`, "success");
    e.target.value = "";
  };

  const contactColumns: ColumnDef<Contact>[] = [
    {
      key: "name",
      label: "Contact",
      exportValue: (r) => `${r.firstName} ${r.lastName}`,
      render: (r) => (
        <div>
          <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
            {r.firstName} {r.lastName}
            {duplicateEmails.has((r.email || "").toLowerCase()) && (
              <Badge tone="rose">
                <AlertCircle className="h-3 w-3" /> Duplicate
              </Badge>
            )}
          </div>
          <div className="text-xs text-slate-500">{r.email}</div>
        </div>
      ),
    },
    { key: "companyName", label: "Company" },
    { key: "title", label: "Role" },
    {
      key: "lifecycle",
      label: "Lifecycle",
      render: (r) => <Badge tone={statusTone(r.lifecycle)}>{r.lifecycle}</Badge>,
    },
    {
      key: "leadScore",
      label: "Lead Score",
      align: "center",
      render: (r) => (
        <div className="inline-flex items-center gap-2">
          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className={`h-full ${r.leadScore >= 80 ? "bg-emerald-500" : r.leadScore >= 60 ? "bg-indigo-500" : "bg-amber-500"}`}
              style={{ width: `${Math.min(100, r.leadScore)}%` }}
            />
          </div>
          <span className="text-xs font-semibold">{r.leadScore}</span>
        </div>
      ),
    },
    { key: "source", label: "Source" },
  ];

  const companyColumns: ColumnDef<Company>[] = [
    { key: "name", label: "Company Name", render: (r) => <span className="font-semibold">{r.name}</span> },
    { key: "industry", label: "Industry" },
    { key: "city", label: "City" },
    { key: "size", label: "Size" },
    {
      key: "annualRevenue",
      label: "Annual Revenue",
      align: "right",
      render: (r) => formatCompact(r.annualRevenue, organization?.currency || "INR"),
    },
    {
      key: "tags",
      label: "Tags",
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          {(r.tags || []).map((t) => (
            <Badge key={t} tone="indigo">{t}</Badge>
          ))}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Leads &amp; Contacts (Customer 360°)</h1>
          <p className="mt-1 text-sm text-slate-500">
            Full interaction timeline, lead scoring, duplicate detection, custom fields, and offline call logging.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="btn-secondary cursor-pointer py-1.5 text-xs">
            <Upload className="h-3.5 w-3.5" />
            Import CSV
            <input type="file" accept=".csv" className="hidden" onChange={handleCsvImport} />
          </label>
          {can("contacts", "create") && (
            <button onClick={() => setCreateOpen(true)} className="btn-primary py-1.5 text-xs">
              <Plus className="h-3.5 w-3.5" /> New Lead / Contact
            </button>
          )}
        </div>
      </div>

      {duplicateEmails.size > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>
            Duplicate detection flagged <strong>{duplicateEmails.size}</strong> email address(es):{" "}
            {Array.from(duplicateEmails).join(", ")}. Review or bulk-delete duplicates below.
          </span>
        </div>
      )}

      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setTab("contacts")}
          className={`border-b-2 px-4 py-2 text-sm font-medium ${tab === "contacts" ? "border-indigo-600 text-indigo-600 dark:text-indigo-400" : "border-transparent text-slate-500"}`}
        >
          Contacts &amp; Leads ({contacts.items.length})
        </button>
        <button
          onClick={() => setTab("companies")}
          className={`border-b-2 px-4 py-2 text-sm font-medium ${tab === "companies" ? "border-indigo-600 text-indigo-600 dark:text-indigo-400" : "border-transparent text-slate-500"}`}
        >
          Companies ({companies.items.length})
        </button>
      </div>

      {tab === "contacts" ? (
        <DataTable
          title="Contacts & Leads"
          data={contacts.items}
          columns={contactColumns}
          searchKeys={["firstName", "lastName", "email", "companyName", "source", "lifecycle"]}
          onRowClick={(r) => setSelected(r)}
          onBulkDelete={can("contacts", "delete") ? (ids) => ids.forEach((id) => void contacts.deleteItem(id)) : undefined}
        />
      ) : (
        <DataTable
          title="Companies"
          data={companies.items}
          columns={companyColumns}
          searchKeys={["name", "industry", "city"]}
        />
      )}

      {/* Customer 360° Slide-over Drawer */}
      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.firstName} ${selected.lastName}` : ""}
        subtitle={selected ? `${selected.title} • ${selected.companyName}` : ""}
      >
        {selected && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(selected.lifecycle)}>{selected.lifecycle}</Badge>
              <Badge tone="indigo">Score: {selected.leadScore}/100</Badge>
              {(selected.tags || []).map((t) => (
                <Badge key={t} tone="slate">{t}</Badge>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800">
              <div><div className="text-slate-400">Email</div><div className="mt-0.5 font-medium">{selected.email}</div></div>
              <div><div className="text-slate-400">Phone</div><div className="mt-0.5 font-medium">{selected.phone || "—"}</div></div>
              <div><div className="text-slate-400">Source</div><div className="mt-0.5 font-medium">{selected.source}</div></div>
              <div><div className="text-slate-400">Company</div><div className="mt-0.5 flex items-center gap-1 font-medium"><Building2 className="h-3 w-3" />{selected.companyName}</div></div>
              {Object.entries(selected.customFields || {}).map(([k, v]) => (
                <div key={k}><div className="text-slate-400">{k}</div><div className="mt-0.5 font-medium">{v}</div></div>
              ))}
            </div>

            {/* Log Call / Note offline-capable */}
            <div className="space-y-2 rounded-xl border border-indigo-200/60 bg-indigo-50/40 p-4 dark:border-indigo-500/20 dark:bg-indigo-500/5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-800 dark:text-indigo-300">
                <PhoneCall className="h-3.5 w-3.5" /> Log Interaction (Works Offline)
              </div>
              <textarea
                rows={2}
                value={callNote}
                onChange={(e) => setCallNote(e.target.value)}
                placeholder="Summarize call, email, or meeting outcome..."
                className="input-base text-xs"
              />
              <div className="flex flex-wrap gap-2">
                {(["CALL", "EMAIL", "MEETING", "NOTE"] as const).map((t) => (
                  <button key={t} onClick={() => void handleLogInteraction(t)} className="btn-secondary py-1 text-xs">
                    + {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Interaction Timeline</h4>
              <div className="space-y-2">
                {(selected.interactions || []).length === 0 ? (
                  <p className="text-xs text-slate-400">No interactions logged yet.</p>
                ) : (
                  selected.interactions.map((i) => (
                    <div key={i.id} className="rounded-lg border p-3 text-xs dark:border-slate-800">
                      <div className="flex items-center justify-between">
                        <Badge tone="indigo">{i.type}</Badge>
                        <span className="text-[11px] text-slate-400">{formatDateTime(i.at)}</span>
                      </div>
                      <p className="mt-1.5 text-slate-700 dark:text-slate-200">{i.summary}</p>
                      <p className="mt-1 text-[11px] text-slate-400">Logged by {i.by}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {(selected.attachments || []).length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Attached Files</h4>
                <div className="space-y-1.5">
                  {selected.attachments.map((a) => (
                    <div key={a.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs dark:border-slate-800">
                      <span className="flex items-center gap-2 font-medium"><Paperclip className="h-3.5 w-3.5 text-slate-400" />{a.name}</span>
                      <span className="text-slate-400">{a.sizeKb} KB</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Create Contact Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Lead / Contact">
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-xs font-medium">First Name</label><input required className="input-base" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></div>
            <div><label className="mb-1 block text-xs font-medium">Last Name</label><input required className="input-base" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-xs font-medium">Email</label><input required type="email" className="input-base" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><label className="mb-1 block text-xs font-medium">Phone</label><input className="input-base" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-xs font-medium">Company</label><input required className="input-base" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></div>
            <div><label className="mb-1 block text-xs font-medium">Title</label><input className="input-base" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Lifecycle</label>
              <select className="input-base" value={form.lifecycle} onChange={(e) => setForm({ ...form, lifecycle: e.target.value as Contact["lifecycle"] })}>
                {["LEAD", "MQL", "SQL", "CUSTOMER", "CHURNED"].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div><label className="mb-1 block text-xs font-medium">Lead Score</label><input type="number" min={0} max={100} className="input-base" value={form.leadScore} onChange={(e) => setForm({ ...form, leadScore: Number(e.target.value) })} /></div>
            <div><label className="mb-1 block text-xs font-medium">Source</label><input className="input-base" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Contact</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
