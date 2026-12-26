"use client";
import React, { useState } from "react";
import { AlertTriangle, ArrowLeftRight, ClipboardCheck, Plus } from "lucide-react";
import type { CycleCount, Product, StockLevel, StockMovement, Warehouse } from "@shared/types";
import { useEntityData } from "@/hooks/useEntityData";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { DataTable, type ColumnDef } from "@/components/ui/DataTable";
import { Badge, statusTone } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Overlay";
import { SkuQrPreview } from "@/components/ui/QrCode";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { apiFetch } from "@/lib/api";

export default function InventoryPage() {
  const { user, organization, can } = useAuth();
  const { pushToast, bumpRevision, status } = useSync();
  const cur = organization?.currency || "INR";

  const stock = useEntityData<StockLevel>("stockLevels");
  const products = useEntityData<Product>("products");
  const warehouses = useEntityData<Warehouse>("warehouses");
  const movements = useEntityData<StockMovement>("stockMovements");
  const cycleCounts = useEntityData<CycleCount>("cycleCounts");

  const [tab, setTab] = useState<"stock" | "products" | "movements" | "counts">("stock");
  const [transferOpen, setTransferOpen] = useState(false);
  const [countOpen, setCountOpen] = useState(false);
  const [transfer, setTransfer] = useState({ productId: "", fromWarehouseId: "", toWarehouseId: "", quantity: 5, reason: "Rebalance safety stock" });
  const [countForm, setCountForm] = useState({ stockId: "", countedQty: 0 });

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/workflows/inventory/transfer", {
        method: "POST",
        body: JSON.stringify({
          productId: transfer.productId || products.items[0]?.id,
          fromWarehouseId: transfer.fromWarehouseId || warehouses.items[0]?.id,
          toWarehouseId: transfer.toWarehouseId || warehouses.items[1]?.id,
          quantity: Number(transfer.quantity),
          reason: transfer.reason,
        }),
      });
      bumpRevision();
      setTransferOpen(false);
      pushToast("Stock Transferred", "Updated both warehouses and logged movement.", "success");
    } catch (err) {
      pushToast("Transfer Failed", err instanceof Error ? err.message : "Error transferring stock", "error");
    }
  };

  const handleCycleCount = async (e: React.FormEvent) => {
    e.preventDefault();
    const row = stock.items.find((s) => s.id === countForm.stockId) || stock.items[0];
    if (!row) return;
    await cycleCounts.createItem({
      countNumber: `CC-2026-${15 + cycleCounts.items.length}`,
      warehouseId: row.warehouseId,
      warehouseName: row.warehouseName,
      productId: row.productId,
      sku: row.sku,
      productName: row.productName,
      systemQty: row.quantityOnHand,
      countedQty: Number(countForm.countedQty),
      variance: Number(countForm.countedQty) - row.quantityOnHand,
      status: "PENDING",
      countedBy: user?.name || "Warehouse",
      countedAt: new Date().toISOString(),
      offlineCaptured: status === "offline",
    });
    setCountOpen(false);
    pushToast("Cycle Count Recorded", status === "offline" ? "Captured offline in IndexedDB Outbox!" : "Synced to server.", "success");
  };

  const stockCols: ColumnDef<StockLevel>[] = [
    {
      key: "sku",
      label: "SKU / QR",
      render: (r) => (
        <div className="flex items-center gap-3">
          <SkuQrPreview value={r.sku} size={40} />
          <div>
            <div className="font-mono text-xs font-bold">{r.sku}</div>
            <div className="text-xs text-slate-500">{r.productName}</div>
          </div>
        </div>
      ),
    },
    { key: "warehouseName", label: "Warehouse" },
    { key: "binLocation", label: "Bin", render: (r) => <span className="font-mono text-xs">{r.binLocation}</span> },
    { key: "batchNumber", label: "Batch / Serial", render: (r) => r.batchNumber || r.serialPrefix || "—" },
    { key: "quantityOnHand", label: "On Hand", align: "right" },
    { key: "quantityReserved", label: "Reserved", align: "right" },
    {
      key: "quantityAvailable",
      label: "Available",
      align: "right",
      render: (r) => (
        <span className={`font-bold ${r.quantityAvailable <= r.reorderLevel ? "text-rose-600" : "text-emerald-600"}`}>
          {r.quantityAvailable}
          {r.quantityAvailable <= r.reorderLevel && <AlertTriangle className="ml-1 inline h-3.5 w-3.5" />}
        </span>
      ),
    },
    {
      key: "state",
      label: "Alert",
      render: (r) =>
        r.quantityAvailable <= r.reorderLevel ? <Badge tone="rose">Reorder Now</Badge> : <Badge tone="emerald">Healthy</Badge>,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inventory &amp; Warehouse Management</h1>
          <p className="mt-1 text-sm text-slate-500">
            Multi-warehouse stock, QR/barcode tracking, batch &amp; serial numbers, transfers, reorder alerts, and offline-ready cycle counts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setCountOpen(true)} className="btn-secondary py-1.5 text-xs">
            <ClipboardCheck className="h-3.5 w-3.5" /> Offline Cycle Count
          </button>
          {can("inventory", "update") && (
            <button onClick={() => setTransferOpen(true)} className="btn-primary py-1.5 text-xs">
              <ArrowLeftRight className="h-3.5 w-3.5" /> Stock Transfer
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800">
        {[
          ["stock", `Stock Levels (${stock.items.length})`],
          ["products", `SKU Catalog (${products.items.length})`],
          ["movements", `Movements (${movements.items.length})`],
          ["counts", `Cycle Counts (${cycleCounts.items.length})`],
        ].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k as typeof tab)} className={`border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? "border-indigo-600 text-indigo-600 dark:text-indigo-400" : "border-transparent text-slate-500"}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === "stock" && <DataTable title="Warehouse Stock" data={stock.items} columns={stockCols} searchKeys={["sku", "productName", "warehouseName", "binLocation", "batchNumber"]} />}

      {tab === "products" && (
        <DataTable
          title="SKU Catalog"
          data={products.items}
          columns={[
            { key: "sku", label: "SKU", render: (r) => <span className="font-mono font-semibold">{r.sku}</span> },
            { key: "barcode", label: "Barcode", render: (r) => <span className="font-mono text-xs">{r.barcode}</span> },
            { key: "name", label: "Product Name" },
            { key: "category", label: "Category", render: (r) => <Badge tone="indigo">{r.category}</Badge> },
            { key: "unitCost", label: "Cost", align: "right", render: (r) => formatCurrency(r.unitCost, cur) },
            { key: "unitPrice", label: "Price", align: "right", render: (r) => formatCurrency(r.unitPrice, cur) },
            { key: "tracking", label: "Traceability", render: (r) => `${r.trackBatch ? "Batch " : ""}${r.trackSerial ? "Serial" : ""}` || "Standard" },
          ]}
        />
      )}

      {tab === "movements" && (
        <DataTable
          title="Stock Movements"
          data={movements.items}
          columns={[
            { key: "createdAt", label: "Time", render: (r) => formatDateTime(r.createdAt) },
            { key: "type", label: "Type", render: (r) => <Badge tone={statusTone(r.type)}>{r.type}</Badge> },
            { key: "sku", label: "SKU", render: (r) => <span className="font-mono font-semibold">{r.sku}</span> },
            { key: "warehouseName", label: "Warehouse" },
            { key: "quantity", label: "Qty Delta", align: "right", render: (r) => <span className={`font-bold ${r.quantity >= 0 ? "text-emerald-600" : "text-rose-600"}`}>{r.quantity >= 0 ? `+${r.quantity}` : r.quantity}</span> },
            { key: "reason", label: "Reason" },
            { key: "performedBy", label: "By" },
          ]}
        />
      )}

      {tab === "counts" && (
        <DataTable
          title="Cycle Counts"
          data={cycleCounts.items}
          columns={[
            { key: "countNumber", label: "Count #", render: (r) => <span className="font-mono font-semibold">{r.countNumber}</span> },
            { key: "sku", label: "SKU" },
            { key: "warehouseName", label: "Warehouse" },
            { key: "systemQty", label: "System", align: "right" },
            { key: "countedQty", label: "Counted", align: "right" },
            { key: "variance", label: "Variance", align: "right", render: (r) => <span className={r.variance !== 0 ? "font-bold text-rose-600" : "text-emerald-600"}>{r.variance}</span> },
            { key: "offlineCaptured", label: "Source", render: (r) => <Badge tone={r.offlineCaptured ? "amber" : "sky"}>{r.offlineCaptured ? "Offline Floor" : "Online"}</Badge> },
            { key: "status", label: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
            {
              key: "reconcile",
              label: "Action",
              sortable: false,
              align: "right",
              render: (r) =>
                r.status !== "RECONCILED" && can("inventory", "approve") ? (
                  <button
                    onClick={async () => {
                      await apiFetch(`/workflows/cycle-counts/${r.id}/reconcile`, { method: "POST" });
                      bumpRevision();
                      pushToast("Stock Reconciled", `${r.sku} adjusted to ${r.countedQty}.`, "success");
                    }}
                    className="btn-primary py-1 text-xs"
                  >
                    Approve &amp; Adjust
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">Done</span>
                ),
            },
          ]}
        />
      )}

      <Modal open={transferOpen} onClose={() => setTransferOpen(false)} title="Inter-Warehouse Stock Transfer">
        <form onSubmit={handleTransfer} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Product SKU</label>
            <select className="input-base" value={transfer.productId || products.items[0]?.id || ""} onChange={(e) => setTransfer({ ...transfer, productId: e.target.value })}>
              {products.items.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">From Warehouse</label>
              <select className="input-base" value={transfer.fromWarehouseId || warehouses.items[0]?.id || ""} onChange={(e) => setTransfer({ ...transfer, fromWarehouseId: e.target.value })}>
                {warehouses.items.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">To Warehouse</label>
              <select className="input-base" value={transfer.toWarehouseId || warehouses.items[1]?.id || ""} onChange={(e) => setTransfer({ ...transfer, toWarehouseId: e.target.value })}>
                {warehouses.items.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
          </div>
          <div><label className="mb-1 block text-xs font-medium">Quantity</label><input type="number" min={1} className="input-base" value={transfer.quantity} onChange={(e) => setTransfer({ ...transfer, quantity: Number(e.target.value) })} /></div>
          <div><label className="mb-1 block text-xs font-medium">Reason</label><input className="input-base" value={transfer.reason} onChange={(e) => setTransfer({ ...transfer, reason: e.target.value })} /></div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setTransferOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Execute Transfer</button>
          </div>
        </form>
      </Modal>

      <Modal open={countOpen} onClose={() => setCountOpen(false)} title="Record Floor Cycle Count (Offline-Ready)">
        <form onSubmit={handleCycleCount} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Warehouse Stock Line</label>
            <select className="input-base" value={countForm.stockId || stock.items[0]?.id || ""} onChange={(e) => {
              const s = stock.items.find((x) => x.id === e.target.value);
              setCountForm({ stockId: e.target.value, countedQty: s?.quantityOnHand || 0 });
            }}>
              {stock.items.map((s) => <option key={s.id} value={s.id}>{s.sku} @ {s.warehouseName} (Sys: {s.quantityOnHand})</option>)}
            </select>
          </div>
          <div><label className="mb-1 block text-xs font-medium">Physical Counted Quantity</label><input type="number" min={0} required className="input-base" value={countForm.countedQty} onChange={(e) => setCountForm({ ...countForm, countedQty: Number(e.target.value) })} /></div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setCountOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary"><Plus className="h-3.5 w-3.5" /> Submit Count</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
