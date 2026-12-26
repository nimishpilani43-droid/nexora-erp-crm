"use client";
import React, { useState } from "react";
import { CheckCircle2, PackageCheck, Star } from "lucide-react";
import type { GoodsReceipt, PurchaseOrder, Requisition, Rfq, Vendor } from "@shared/types";
import { useEntityData } from "@/hooks/useEntityData";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { DataTable, type ColumnDef } from "@/components/ui/DataTable";
import { Badge, statusTone } from "@/components/ui/Badge";
import { formatCompact, formatDate } from "@/lib/utils";
import { apiFetch } from "@/lib/api";

export default function ProcurementPage() {
  const { organization, can } = useAuth();
  const { pushToast, bumpRevision } = useSync();
  const cur = organization?.currency || "INR";

  const vendors = useEntityData<Vendor>("vendors");
  const pos = useEntityData<PurchaseOrder>("purchaseOrders");
  const grns = useEntityData<GoodsReceipt>("goodsReceipts");
  const reqs = useEntityData<Requisition>("requisitions");
  const rfqs = useEntityData<Rfq>("rfqs");

  const [tab, setTab] = useState<"pos" | "vendors" | "grns" | "req" | "rfq">("pos");

  const receivePo = async (po: PurchaseOrder) => {
    try {
      const res = await apiFetch<{ goodsReceipt: { grnNumber: string }; invoice: { invoiceNumber: string } }>(
        `/workflows/purchase-orders/${po.id}/receive`,
        { method: "POST" }
      );
      bumpRevision();
      pushToast(
        "3-Way Match Complete",
        `Received ${res.goodsReceipt.grnNumber}, added stock & matched ${res.invoice.invoiceNumber} to ${po.poNumber}.`,
        "success"
      );
    } catch (err) {
      pushToast("Error", err instanceof Error ? err.message : "Could not receive PO", "error");
    }
  };

  const poCols: ColumnDef<PurchaseOrder>[] = [
    { key: "poNumber", label: "PO #", render: (r) => <span className="font-mono font-semibold">{r.poNumber}</span> },
    { key: "vendorName", label: "Vendor" },
    { key: "warehouseName", label: "Target Warehouse" },
    { key: "status", label: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "threeWayMatch", label: "3-Way Match", render: (r) => <Badge tone={statusTone(r.threeWayMatch)}>{r.threeWayMatch}</Badge> },
    { key: "total", label: "Total", align: "right", render: (r) => <span className="font-semibold">{formatCompact(r.total, r.currency)}</span> },
    { key: "expectedDate", label: "Expected", render: (r) => formatDate(r.expectedDate) },
    {
      key: "action",
      label: "Receive & Match",
      sortable: false,
      align: "right",
      render: (r) =>
        r.threeWayMatch === "MATCHED" ? (
          <Badge tone="emerald"><CheckCircle2 className="h-3 w-3" /> Matched</Badge>
        ) : (
          <button
            disabled={!can("procurement", "approve")}
            onClick={() => void receivePo(r)}
            className="btn-primary py-1 text-xs"
          >
            <PackageCheck className="h-3.5 w-3.5" /> Receive GRN &amp; Match
          </button>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Procurement &amp; Vendor Management</h1>
        <p className="mt-1 text-sm text-slate-500">
          Supplier scorecards, purchase requisitions, RFQs, Purchase Orders, GRNs, and automated 3-way matching (PO vs. GRN vs. Bill).
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800">
        {[
          ["pos", `Purchase Orders (${pos.items.length})`],
          ["vendors", `Vendors (${vendors.items.length})`],
          ["grns", `GRNs (${grns.items.length})`],
          ["req", `Requisitions (${reqs.items.length})`],
          ["rfq", `RFQs (${rfqs.items.length})`],
        ].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k as typeof tab)} className={`border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? "border-indigo-600 text-indigo-600 dark:text-indigo-400" : "border-transparent text-slate-500"}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === "pos" && <DataTable title="Purchase Orders" data={pos.items} columns={poCols} searchKeys={["poNumber", "vendorName", "status"]} />}

      {tab === "vendors" && (
        <DataTable
          title="Vendors"
          data={vendors.items}
          columns={[
            { key: "name", label: "Vendor", render: (r) => <div><div className="font-semibold">{r.name}</div><div className="text-xs text-slate-500">{r.email}</div></div> },
            { key: "category", label: "Category" },
            { key: "paymentTerms", label: "Terms" },
            { key: "rating", label: "Rating", align: "center", render: (r) => <span className="inline-flex items-center gap-1 font-semibold text-amber-600"><Star className="h-3.5 w-3.5 fill-amber-400" />{r.rating}</span> },
            { key: "onTimeDeliveryPct", label: "On-Time %", align: "right", render: (r) => `${r.onTimeDeliveryPct}%` },
            { key: "defectRatePct", label: "Defect %", align: "right", render: (r) => `${r.defectRatePct}%` },
            { key: "totalSpend", label: "Spend", align: "right", render: (r) => formatCompact(r.totalSpend, cur) },
          ]}
        />
      )}

      {tab === "grns" && (
        <DataTable
          title="Goods Receipt Notes"
          data={grns.items}
          columns={[
            { key: "grnNumber", label: "GRN #", render: (r) => <span className="font-mono font-semibold">{r.grnNumber}</span> },
            { key: "poNumber", label: "PO #" },
            { key: "vendorName", label: "Vendor" },
            { key: "warehouseName", label: "Warehouse" },
            { key: "receivedBy", label: "Received By" },
            { key: "receivedDate", label: "Date", render: (r) => formatDate(r.receivedDate) },
            { key: "status", label: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
          ]}
        />
      )}

      {tab === "req" && (
        <DataTable
          title="Purchase Requisitions"
          data={reqs.items}
          columns={[
            { key: "reqNumber", label: "Req #", render: (r) => <span className="font-mono font-semibold">{r.reqNumber}</span> },
            { key: "department", label: "Department" },
            { key: "productName", label: "Item" },
            { key: "quantity", label: "Qty", align: "right" },
            { key: "estimatedCost", label: "Est. Cost", align: "right", render: (r) => formatCompact(r.estimatedCost, cur) },
            { key: "requestedBy", label: "Requested By" },
            { key: "status", label: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
          ]}
        />
      )}

      {tab === "rfq" && (
        <DataTable
          title="Requests for Quotation"
          data={rfqs.items}
          columns={[
            { key: "rfqNumber", label: "RFQ #", render: (r) => <span className="font-mono font-semibold">{r.rfqNumber}</span> },
            { key: "vendorName", label: "Vendor" },
            { key: "productName", label: "Item" },
            { key: "quantity", label: "Qty", align: "right" },
            { key: "quotedPrice", label: "Quoted Price", align: "right", render: (r) => r.quotedPrice ? formatCompact(r.quotedPrice, cur) : "—" },
            { key: "leadTimeDays", label: "Lead Time", align: "right", render: (r) => r.leadTimeDays ? `${r.leadTimeDays} days` : "—" },
            { key: "status", label: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
          ]}
        />
      )}
    </div>
  );
}
