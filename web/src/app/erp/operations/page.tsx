"use client";
import React, { useState } from "react";
import { ArrowRight, Clock, Layers } from "lucide-react";
import type { Bom, FulfillmentStatus, ProjectTask, SalesOrder, TimeLog, WorkOrder } from "@shared/types";
import { useEntityData } from "@/hooks/useEntityData";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { DataTable, type ColumnDef } from "@/components/ui/DataTable";
import { Badge, statusTone } from "@/components/ui/Badge";
import { formatCompact, formatCurrency, formatDate } from "@/lib/utils";

const FLOW: FulfillmentStatus[] = ["PENDING", "PICKED", "PACKED", "SHIPPED", "DELIVERED"];

export default function OperationsPage() {
  const { organization, can } = useAuth();
  const { pushToast } = useSync();
  const cur = organization?.currency || "INR";

  const orders = useEntityData<SalesOrder>("salesOrders");
  const boms = useEntityData<Bom>("boms");
  const workOrders = useEntityData<WorkOrder>("workOrders");
  const tasks = useEntityData<ProjectTask>("tasks");
  const timeLogs = useEntityData<TimeLog>("timeLogs");

  const [tab, setTab] = useState<"orders" | "bom" | "tasks" | "time">("orders");

  const advanceOrder = async (so: SalesOrder) => {
    const idx = FLOW.indexOf(so.status);
    if (idx < 0 || idx >= FLOW.length - 1) return;
    const next = FLOW[idx + 1];
    await orders.updateItem(so.id, {
      status: next,
      trackingNumber: next === "SHIPPED" ? `NXR${Date.now().toString().slice(-8)}IN` : so.trackingNumber,
      carrier: next === "SHIPPED" ? "BlueDart Express" : so.carrier,
    });
    pushToast("Order Advanced", `${so.orderNumber} moved to ${next}.`, "success");
  };

  const orderCols: ColumnDef<SalesOrder>[] = [
    { key: "orderNumber", label: "Order #", render: (r) => <span className="font-mono font-semibold">{r.orderNumber}</span> },
    { key: "customerName", label: "Customer" },
    { key: "warehouseName", label: "Warehouse" },
    { key: "status", label: "Fulfillment Stage", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "inventoryDeducted", label: "Stock", render: (r) => <Badge tone={r.inventoryDeducted ? "emerald" : "amber"}>{r.inventoryDeducted ? "Deducted" : "Pending"}</Badge> },
    { key: "trackingNumber", label: "Tracking", render: (r) => r.trackingNumber ? <span className="font-mono text-xs">{r.trackingNumber}</span> : "—" },
    { key: "total", label: "Total", align: "right", render: (r) => <span className="font-semibold">{formatCompact(r.total, r.currency)}</span> },
    {
      key: "advance",
      label: "Advance Stage",
      sortable: false,
      align: "right",
      render: (r) => {
        const idx = FLOW.indexOf(r.status);
        if (idx < 0 || idx >= FLOW.length - 1) return <Badge tone="emerald">Completed</Badge>;
        return (
          <button disabled={!can("operations", "update")} onClick={() => void advanceOrder(r)} className="btn-primary py-1 text-xs">
            → {FLOW[idx + 1]} <ArrowRight className="h-3 w-3" />
          </button>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Operations, Fulfillment &amp; Manufacturing</h1>
        <p className="mt-1 text-sm text-slate-500">
          Sales Order fulfillment pipeline (Pending → Picked → Packed → Shipped → Delivered), Bill of Materials (BOM), Work Orders, project tasks, and time tracking.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800">
        {[
          ["orders", `Sales Orders (${orders.items.length})`],
          ["bom", `BOM & Work Orders (${workOrders.items.length})`],
          ["tasks", `Project Tasks (${tasks.items.length})`],
          ["time", `Time Logs (${timeLogs.items.length})`],
        ].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k as typeof tab)} className={`border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? "border-indigo-600 text-indigo-600 dark:text-indigo-400" : "border-transparent text-slate-500"}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === "orders" && <DataTable title="Sales Orders" data={orders.items} columns={orderCols} searchKeys={["orderNumber", "customerName", "status"]} />}

      {tab === "bom" && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            {boms.items.map((b) => (
              <div key={b.id} className="card-surface p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2"><Layers className="h-4 w-4 text-indigo-500" /><span className="font-mono text-sm font-bold">{b.code}</span></div>
                  <Badge tone="indigo">{b.versionLabel}</Badge>
                </div>
                <div className="mt-1 text-sm font-semibold">{b.productName}</div>
                <div className="mt-3 space-y-1.5 text-xs">
                  {b.components.map((c) => (
                    <div key={c.sku} className="flex justify-between rounded bg-slate-50 px-2.5 py-1.5 dark:bg-slate-950">
                      <span>{c.quantity}× {c.name} ({c.sku})</span>
                      <span className="font-medium">{formatCurrency(c.unitCost, cur)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex justify-between border-t pt-2 text-xs font-semibold dark:border-slate-800">
                  <span>Material Cost: {formatCurrency(b.totalMaterialCost, cur)}</span>
                  <span>Labor: {b.laborMinutes} min</span>
                </div>
              </div>
            ))}
          </div>
          <DataTable
            title="Production Work Orders"
            data={workOrders.items}
            columns={[
              { key: "woNumber", label: "WO #", render: (r) => <span className="font-mono font-semibold">{r.woNumber}</span> },
              { key: "productName", label: "Product" },
              { key: "warehouseName", label: "Plant" },
              { key: "quantity", label: "Batch Qty", align: "right" },
              { key: "status", label: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
              { key: "progressPct", label: "Progress", align: "right", render: (r) => `${r.progressPct}%` },
              { key: "dueDate", label: "Due", render: (r) => formatDate(r.dueDate) },
            ]}
          />
        </div>
      )}

      {tab === "tasks" && (
        <DataTable
          title="Project Tasks & Milestones"
          data={tasks.items}
          columns={[
            { key: "title", label: "Task", render: (r) => <span className="font-medium">{r.title}</span> },
            { key: "projectName", label: "Project" },
            { key: "milestone", label: "Milestone", render: (r) => <Badge tone="purple">{r.milestone}</Badge> },
            { key: "assigneeName", label: "Assignee" },
            { key: "priority", label: "Priority", render: (r) => <Badge tone={statusTone(r.priority)}>{r.priority}</Badge> },
            { key: "status", label: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
            { key: "hours", label: "Hours", align: "right", render: (r) => `${r.loggedHours} / ${r.estimatedHours}h` },
          ]}
        />
      )}

      {tab === "time" && (
        <DataTable
          title="Time Logs"
          data={timeLogs.items}
          columns={[
            { key: "date", label: "Date", render: (r) => formatDate(r.date) },
            { key: "employeeName", label: "Employee" },
            { key: "taskTitle", label: "Task" },
            { key: "hours", label: "Hours", align: "right", render: (r) => <span className="inline-flex items-center gap-1 font-semibold"><Clock className="h-3 w-3" />{r.hours}h</span> },
            { key: "billable", label: "Billable", render: (r) => <Badge tone={r.billable ? "emerald" : "slate"}>{r.billable ? "Billable" : "Internal"}</Badge> },
            { key: "notes", label: "Notes" },
          ]}
        />
      )}
    </div>
  );
}
