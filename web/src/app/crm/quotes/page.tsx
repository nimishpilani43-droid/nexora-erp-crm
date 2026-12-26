"use client";
import React, { useState } from "react";
import { ArrowRight, CheckCircle2, Plus } from "lucide-react";
import type { Product, Quote, Warehouse } from "@shared/types";
import { useEntityData } from "@/hooks/useEntityData";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { DataTable, type ColumnDef } from "@/components/ui/DataTable";
import { Badge, statusTone } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Overlay";
import { formatCurrency, formatDate, genId } from "@/lib/utils";
import { apiFetch } from "@/lib/api";

export default function QuotesPage() {
  const { organization, can } = useAuth();
  const { pushToast, bumpRevision } = useSync();
  const quotes = useEntityData<Quote>("quotes");
  const products = useEntityData<Product>("products");
  const warehouses = useEntityData<Warehouse>("warehouses");
  const cur = organization?.currency || "INR";

  const [createOpen, setCreateOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [form, setForm] = useState({
    customerName: "Apex Robotics Ltd",
    customerEmail: "s.joshi@apexrobotics.example",
    productId: "",
    quantity: 10,
    discountPct: 5,
    notes: "Standard 30-day payment terms. Taxes calculated automatically (GST 18%).",
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const prd = products.items.find((p) => p.id === form.productId) || products.items[0];
    if (!prd) return;
    const subtotal = prd.unitPrice * form.quantity;
    const discountTotal = subtotal * (form.discountPct / 100);
    const taxable = subtotal - discountTotal;
    const taxTotal = taxable * (prd.taxPct / 100);
    const total = taxable + taxTotal;

    await quotes.createItem({
      quoteNumber: `QT-2026-${1003 + quotes.items.length}`,
      customerName: form.customerName,
      customerEmail: form.customerEmail,
      currency: cur,
      status: "APPROVED",
      validUntil: new Date(Date.now() + 30 * 86400000).toISOString(),
      items: [
        {
          id: genId("qi"),
          productId: prd.id,
          sku: prd.sku,
          name: prd.name,
          quantity: form.quantity,
          unitPrice: prd.unitPrice,
          discountPct: form.discountPct,
          taxPct: prd.taxPct,
          lineTotal: Math.round(total),
        },
      ],
      subtotal: Math.round(subtotal),
      discountTotal: Math.round(discountTotal),
      taxTotal: Math.round(taxTotal),
      total: Math.round(total),
      notes: form.notes,
    });
    setCreateOpen(false);
    pushToast("Quote Created", "Draft linked to live ERP SKU pricing.", "success");
  };

  const handleConvert = async (quote: Quote) => {
    setBusyId(quote.id);
    try {
      const res = await apiFetch<{
        salesOrder: { orderNumber: string };
        invoice: { invoiceNumber: string };
        journalEntry: { entryNumber: string };
      }>(`/workflows/quotes/${quote.id}/convert`, {
        method: "POST",
        body: JSON.stringify({ warehouseId: warehouses.items[0]?.id }),
      });
      bumpRevision();
      pushToast(
        "Quote Converted End-to-End!",
        `Created ${res.salesOrder.orderNumber}, deducted warehouse stock, issued ${res.invoice.invoiceNumber} & posted ${res.journalEntry.entryNumber}.`,
        "success"
      );
    } catch (err) {
      pushToast("Conversion Failed", err instanceof Error ? err.message : "Requires online connection", "error");
    } finally {
      setBusyId(null);
    }
  };

  const columns: ColumnDef<Quote>[] = [
    { key: "quoteNumber", label: "Quote #", render: (r) => <span className="font-mono font-semibold">{r.quoteNumber}</span> },
    { key: "customerName", label: "Customer" },
    {
      key: "status",
      label: "Status",
      render: (r) => <Badge tone={statusTone(r.status)}>{r.status.replace("_", " ")}</Badge>,
    },
    { key: "discountTotal", label: "Discount", align: "right", render: (r) => formatCurrency(r.discountTotal, r.currency) },
    { key: "taxTotal", label: "Tax (GST)", align: "right", render: (r) => formatCurrency(r.taxTotal, r.currency) },
    { key: "total", label: "Total", align: "right", render: (r) => <span className="font-semibold">{formatCurrency(r.total, r.currency)}</span> },
    { key: "validUntil", label: "Valid Until", render: (r) => formatDate(r.validUntil) },
    {
      key: "actions",
      label: "ERP Conversion",
      sortable: false,
      align: "right",
      render: (r) =>
        r.status === "CONVERTED" ? (
          <Badge tone="emerald">
            <CheckCircle2 className="h-3 w-3" /> SO &amp; INV Created
          </Badge>
        ) : (
          <button
            disabled={busyId === r.id || !can("quotes", "approve")}
            onClick={(e) => {
              e.stopPropagation();
              void handleConvert(r);
            }}
            className="btn-primary py-1 text-xs"
          >
            {busyId === r.id ? "Converting..." : "Convert → SO + Invoice"}
            <ArrowRight className="h-3 w-3" />
          </button>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Quotes, Proposals &amp; Order Conversion</h1>
          <p className="mt-1 text-sm text-slate-500">
            Branded quotes linked to live ERP pricing &amp; GST. One click converts into Sales Order, deducts warehouse stock, issues AR Invoice, and posts General Ledger journal entries.
          </p>
        </div>
        {can("quotes", "create") && (
          <button onClick={() => setCreateOpen(true)} className="btn-primary py-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" /> New Quote
          </button>
        )}
      </div>

      <DataTable
        title="Quotes"
        data={quotes.items}
        columns={columns}
        searchKeys={["quoteNumber", "customerName", "status"]}
      />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Branded Quote">
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-xs font-medium">Customer Name</label><input required className="input-base" value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} /></div>
            <div><label className="mb-1 block text-xs font-medium">Customer Email</label><input required type="email" className="input-base" value={form.customerEmail} onChange={(e) => setForm({ ...form, customerEmail: e.target.value })} /></div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">ERP Product / SKU</label>
            <select className="input-base" value={form.productId || products.items[0]?.id || ""} onChange={(e) => setForm({ ...form, productId: e.target.value })}>
              {products.items.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name} ({formatCurrency(p.unitPrice, cur)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-xs font-medium">Quantity</label><input type="number" min={1} className="input-base" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} /></div>
            <div><label className="mb-1 block text-xs font-medium">Discount %</label><input type="number" min={0} max={50} className="input-base" value={form.discountPct} onChange={(e) => setForm({ ...form, discountPct: Number(e.target.value) })} /></div>
          </div>
          <div><label className="mb-1 block text-xs font-medium">Notes / Terms</label><textarea rows={2} className="input-base" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Quote</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
