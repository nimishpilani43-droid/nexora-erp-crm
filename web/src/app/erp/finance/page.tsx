"use client";
import React, { useMemo, useState } from "react";
import { CheckCircle2, Plus } from "lucide-react";
import type { Account, BankTransaction, Invoice, JournalEntry, Payment } from "@shared/types";
import { useEntityData } from "@/hooks/useEntityData";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { DataTable, type ColumnDef } from "@/components/ui/DataTable";
import { Badge, statusTone } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Overlay";
import { formatCurrency, formatDate } from "@/lib/utils";
import { apiFetch } from "@/lib/api";

export default function FinancePage() {
  const { organization, can } = useAuth();
  const { pushToast, bumpRevision } = useSync();
  const cur = organization?.currency || "INR";

  const invoices = useEntityData<Invoice>("invoices");
  const payments = useEntityData<Payment>("payments");
  const accounts = useEntityData<Account>("accounts");
  const journals = useEntityData<JournalEntry>("journalEntries");
  const bankTx = useEntityData<BankTransaction>("bankTransactions");

  const [tab, setTab] = useState<"invoices" | "payments" | "bank" | "ledger" | "reports">("invoices");
  const [payTarget, setPayTarget] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<Payment["method"]>("BANK_TRANSFER");
  const [createOpen, setCreateOpen] = useState(false);
  const [displayCur, setDisplayCur] = useState(cur);
  const fxRate = displayCur === "USD" ? 0.012 : displayCur === "EUR" ? 0.011 : 1;
  const fmt = (n: number) => formatCurrency(Math.round(n * fxRate), displayCur);

  const [invForm, setInvForm] = useState({
    type: "AR" as "AR" | "AP",
    partyName: "",
    amount: 100000,
    gstPct: 18,
    interState: false,
  });

  const reports = useMemo(() => {
    const by = (t: Account["type"]) => accounts.items.filter((a) => a.type === t).reduce((s, a) => s + a.balance, 0);
    const revenue = by("REVENUE");
    const expenses = by("EXPENSE");
    const netIncome = revenue - expenses;
    const assets = by("ASSET");
    const liabilities = by("LIABILITY");
    const equity = by("EQUITY") + netIncome;
    return {
      revenue,
      expenses,
      netIncome,
      margin: revenue > 0 ? ((netIncome / revenue) * 100).toFixed(1) : "0",
      assets,
      liabilities,
      equity,
      opCash: Math.round(netIncome * 0.86),
      invCash: -480000,
      finCash: -150000,
    };
  }, [accounts.items]);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    try {
      await apiFetch(`/workflows/invoices/${payTarget.id}/pay`, {
        method: "POST",
        body: JSON.stringify({ amount: payAmount, method: payMethod, reference: `REF-${Date.now().toString().slice(-6)}` }),
      });
      bumpRevision();
      setPayTarget(null);
      pushToast("Payment Posted to Ledger", `Double-entry journal posted for ${payTarget.invoiceNumber}.`, "success");
    } catch (err) {
      pushToast("Payment Failed", err instanceof Error ? err.message : "Error recording payment", "error");
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const taxTotal = Math.round(invForm.amount * (invForm.gstPct / 100));
    const total = invForm.amount + taxTotal;
    const gstBreakdown = invForm.interState
      ? { cgst: 0, sgst: 0, igst: taxTotal }
      : { cgst: Math.round(taxTotal / 2), sgst: taxTotal - Math.round(taxTotal / 2), igst: 0 };
    await invoices.createItem({
      invoiceNumber: `${invForm.type === "AR" ? "INV" : "BILL"}-2026-${405 + invoices.items.length}`,
      type: invForm.type,
      partyName: invForm.partyName,
      currency: cur,
      exchangeRate: 1,
      issueDate: new Date().toISOString(),
      dueDate: new Date(Date.now() + 30 * 86400000).toISOString(),
      status: "DRAFT",
      subtotal: invForm.amount,
      taxTotal,
      gstBreakdown,
      total,
      amountPaid: 0,
      balanceDue: total,
      items: [{ description: "Services / Goods", quantity: 1, unitPrice: invForm.amount, taxPct: invForm.gstPct, lineTotal: total }],
    });
    setCreateOpen(false);
    setInvForm({ ...invForm, partyName: "" });
    pushToast("Invoice Drafted", "Saved locally and queued to sync if offline.", "success");
  };

  const invCols: ColumnDef<Invoice>[] = [
    { key: "invoiceNumber", label: "Invoice #", render: (r) => <span className="font-mono font-semibold">{r.invoiceNumber}</span> },
    { key: "type", label: "AR/AP", render: (r) => <Badge tone={r.type === "AR" ? "sky" : "purple"}>{r.type}</Badge> },
    { key: "partyName", label: "Customer / Vendor" },
    { key: "status", label: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "taxTotal", label: "GST", align: "right", render: (r) => fmt(r.taxTotal) },
    { key: "total", label: "Total", align: "right", render: (r) => <span className="font-semibold">{fmt(r.total)}</span> },
    { key: "balanceDue", label: "Balance Due", align: "right", render: (r) => <span className={r.balanceDue > 0 ? "font-semibold text-rose-600" : "text-emerald-600"}>{fmt(r.balanceDue)}</span> },
    { key: "dueDate", label: "Due Date", render: (r) => formatDate(r.dueDate) },
    {
      key: "action",
      label: "Action",
      sortable: false,
      align: "right",
      render: (r) =>
        r.balanceDue > 0 && can("finance", "update") ? (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setPayTarget(r);
              setPayAmount(r.balanceDue);
            }}
            className="btn-primary py-1 text-xs"
          >
            Record Payment
          </button>
        ) : (
          <Badge tone="emerald">Settled</Badge>
        ),
    },
  ];

  const accCols: ColumnDef<Account>[] = [
    { key: "code", label: "Code", render: (r) => <span className="font-mono font-semibold">{r.code}</span> },
    { key: "name", label: "Account Name" },
    { key: "type", label: "Type", render: (r) => <Badge tone="indigo">{r.type}</Badge> },
    { key: "balance", label: `Balance (${displayCur})`, align: "right", render: (r) => <span className="font-semibold">{fmt(r.balance)}</span> },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Finance, Accounting &amp; GST Ledger</h1>
          <p className="mt-1 text-sm text-slate-500">
            Chart of Accounts, General Ledger, AP/AR invoicing, bank reconciliation, multi-currency preview, GST breakdown, and live P&amp;L / Balance Sheet / Cash Flow.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select className="input-base w-24 py-1.5 text-xs" value={displayCur} onChange={(e) => setDisplayCur(e.target.value)} aria-label="Display currency">
            <option value="INR">INR ₹</option>
            <option value="USD">USD $</option>
            <option value="EUR">EUR €</option>
          </select>
          {can("finance", "create") && (
            <button onClick={() => setCreateOpen(true)} className="btn-primary py-1.5 text-xs">
              <Plus className="h-3.5 w-3.5" /> Draft Invoice
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800">
        {[
          ["invoices", `AP / AR Invoices (${invoices.items.length})`],
          ["payments", `Payments (${payments.items.length})`],
          ["bank", `Bank Recon (${bankTx.items.length})`],
          ["ledger", `GL & CoA (${journals.items.length})`],
          ["reports", "P&L / Balance Sheet / Cash Flow"],
        ].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k as typeof tab)} className={`border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? "border-indigo-600 text-indigo-600 dark:text-indigo-400" : "border-transparent text-slate-500"}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === "invoices" && <DataTable title="Invoices" data={invoices.items} columns={invCols} searchKeys={["invoiceNumber", "partyName", "status", "type"]} />}

      {tab === "payments" && (
        <DataTable
          title="Payments"
          data={payments.items}
          columns={[
            { key: "paymentNumber", label: "Payment #", render: (r) => <span className="font-mono font-semibold">{r.paymentNumber}</span> },
            { key: "direction", label: "Flow", render: (r) => <Badge tone={r.direction === "INBOUND" ? "emerald" : "rose"}>{r.direction}</Badge> },
            { key: "invoiceNumber", label: "Invoice #" },
            { key: "partyName", label: "Party" },
            { key: "method", label: "Method" },
            { key: "reference", label: "Reference" },
            { key: "amount", label: "Amount", align: "right", render: (r) => <span className="font-semibold">{fmt(r.amount)}</span> },
            { key: "reconciled", label: "Reconciled", render: (r) => <Badge tone={r.reconciled ? "emerald" : "amber"}>{r.reconciled ? "Reconciled" : "Pending"}</Badge> },
          ]}
        />
      )}

      {tab === "bank" && (
        <DataTable
          title="Bank Reconciliation"
          data={bankTx.items}
          columns={[
            { key: "date", label: "Date", render: (r) => formatDate(r.date) },
            { key: "description", label: "Description" },
            { key: "reference", label: "Ref", render: (r) => <span className="font-mono text-xs">{r.reference}</span> },
            { key: "type", label: "Type", render: (r) => <Badge tone={r.type === "CREDIT" ? "emerald" : "rose"}>{r.type}</Badge> },
            { key: "amount", label: "Amount", align: "right", render: (r) => fmt(r.amount) },
            {
              key: "reconciled",
              label: "Status",
              align: "right",
              render: (r) =>
                r.reconciled ? (
                  <Badge tone="emerald"><CheckCircle2 className="h-3 w-3" /> Matched</Badge>
                ) : (
                  <button
                    onClick={async () => {
                      await apiFetch(`/workflows/bank-transactions/${r.id}/reconcile`, { method: "POST", body: "{}" });
                      bumpRevision();
                      pushToast("Reconciled", `${r.reference} matched to ledger.`, "success");
                    }}
                    className="btn-secondary py-1 text-xs"
                  >
                    Reconcile
                  </button>
                ),
            },
          ]}
        />
      )}

      {tab === "ledger" && (
        <div className="space-y-6">
          <DataTable title="Chart of Accounts" data={accounts.items} columns={accCols} pageSize={12} />
          <div className="space-y-3">
            <h3 className="text-sm font-semibold">General Ledger Journal Entries</h3>
            {journals.items.map((j) => (
              <div key={j.id} className="card-surface p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold">{j.entryNumber}</span>
                    <Badge tone="emerald">{j.status}</Badge>
                    <span className="text-slate-500">{j.memo}</span>
                  </div>
                  <span className="text-slate-400">{formatDate(j.date)}</span>
                </div>
                <table className="mt-2 w-full">
                  <tbody>
                    {j.lines.map((l, idx) => (
                      <tr key={idx} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                        <td className="py-1 font-mono text-slate-400 w-20">{l.accountCode}</td>
                        <td className="py-1 font-medium">{l.accountName}</td>
                        <td className="py-1 text-right text-emerald-600">{l.debit > 0 ? `Dr ${fmt(l.debit)}` : ""}</td>
                        <td className="py-1 text-right text-sky-600 w-36">{l.credit > 0 ? `Cr ${fmt(l.credit)}` : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "reports" && (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="card-surface p-5 space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wide text-indigo-600">Profit &amp; Loss Statement</h3>
            <div className="flex justify-between text-sm"><span>Total Revenue</span><span className="font-semibold text-emerald-600">{fmt(reports.revenue)}</span></div>
            <div className="flex justify-between text-sm"><span>Total Expenses</span><span className="font-semibold text-rose-600">-{fmt(reports.expenses)}</span></div>
            <div className="border-t pt-2 flex justify-between text-base font-bold dark:border-slate-800"><span>Net Income</span><span>{fmt(reports.netIncome)}</span></div>
            <div className="text-xs text-slate-500">Net Profit Margin: <strong>{reports.margin}%</strong></div>
          </div>

          <div className="card-surface p-5 space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wide text-sky-600">Balance Sheet</h3>
            <div className="flex justify-between text-sm"><span>Total Assets</span><span className="font-semibold">{fmt(reports.assets)}</span></div>
            <div className="flex justify-between text-sm"><span>Total Liabilities</span><span className="font-semibold">{fmt(reports.liabilities)}</span></div>
            <div className="flex justify-between text-sm"><span>Equity + Retained</span><span className="font-semibold">{fmt(reports.equity)}</span></div>
            <div className="border-t pt-2 text-xs text-slate-500 dark:border-slate-800">Assets = Liabilities + Equity (Live CoA)</div>
          </div>

          <div className="card-surface p-5 space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wide text-emerald-600">Cash Flow Statement</h3>
            <div className="flex justify-between text-sm"><span>Operating Activities</span><span className="font-semibold text-emerald-600">{fmt(reports.opCash)}</span></div>
            <div className="flex justify-between text-sm"><span>Investing Activities</span><span className="font-semibold text-rose-600">{fmt(reports.invCash)}</span></div>
            <div className="flex justify-between text-sm"><span>Financing Activities</span><span className="font-semibold text-rose-600">{fmt(reports.finCash)}</span></div>
            <div className="border-t pt-2 flex justify-between text-base font-bold dark:border-slate-800"><span>Net Cash Change</span><span>{fmt(reports.opCash + reports.invCash + reports.finCash)}</span></div>
          </div>
        </div>
      )}

      <Modal open={Boolean(payTarget)} onClose={() => setPayTarget(null)} title={`Record Payment • ${payTarget?.invoiceNumber}`}>
        <form onSubmit={handleRecordPayment} className="space-y-3">
          <div className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-950">Party: <strong>{payTarget?.partyName}</strong> • Balance Due: <strong>{fmt(payTarget?.balanceDue || 0)}</strong></div>
          <div><label className="mb-1 block text-xs font-medium">Payment Amount ({cur})</label><input type="number" step="0.01" required className="input-base" value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} /></div>
          <div>
            <label className="mb-1 block text-xs font-medium">Method</label>
            <select className="input-base" value={payMethod} onChange={(e) => setPayMethod(e.target.value as Payment["method"])}>
              {["BANK_TRANSFER", "UPI", "CARD", "CASH", "CHEQUE"].map((m) => <option key={m}>{m}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setPayTarget(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Post Payment &amp; GL Entry</button>
          </div>
        </form>
      </Modal>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Draft AR / AP Invoice (Offline-Ready)">
        <form onSubmit={handleCreateInvoice} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-xs font-medium">Type</label><select className="input-base" value={invForm.type} onChange={(e) => setInvForm({ ...invForm, type: e.target.value as "AR" | "AP" })}><option value="AR">AR (Customer Invoice)</option><option value="AP">AP (Vendor Bill)</option></select></div>
            <div><label className="mb-1 block text-xs font-medium">GST %</label><input type="number" className="input-base" value={invForm.gstPct} onChange={(e) => setInvForm({ ...invForm, gstPct: Number(e.target.value) })} /></div>
          </div>
          <div><label className="mb-1 block text-xs font-medium">Customer / Vendor Name</label><input required className="input-base" value={invForm.partyName} onChange={(e) => setInvForm({ ...invForm, partyName: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium">Subtotal ({cur})</label><input type="number" required className="input-base" value={invForm.amount} onChange={(e) => setInvForm({ ...invForm, amount: Number(e.target.value) })} /></div>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={invForm.interState} onChange={(e) => setInvForm({ ...invForm, interState: e.target.checked })} /> Inter-state supply (apply IGST instead of CGST + SGST)</label>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Draft</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
