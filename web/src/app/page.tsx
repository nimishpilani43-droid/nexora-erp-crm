"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CreditCard,
  Headphones,
  RefreshCw,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch } from "@/lib/api";
import { useSync } from "@/context/SyncContext";
import { useAuth } from "@/context/AuthContext";
import { formatCompact, formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/Badge";
import type { AuditLog } from "@shared/types";

interface DashboardPayload {
  kpis: {
    pipelineValue: number;
    weightedForecast: number;
    wonRevenue: number;
    mrrTotal: number;
    cashBalance: number;
    overdueAmount: number;
    overdueCount: number;
    stockValuation: number;
    lowStockCount: number;
    openTicketCount: number;
    breachedTicketCount: number;
    openConflicts: number;
    onlineUsers: string[];
  };
  charts: {
    pipelineByStage: { stage: string; count: number; value: number }[];
    cashFlowTrend: { month: string; inflow: number; outflow: number; revenue: number }[];
    stockByWarehouse: { warehouse: string; units: number; value: number }[];
  };
  financials: {
    pnl: { revenue: number; expenses: number; netIncome: number; marginPct: number };
    balanceSheet: { assets: number; liabilities: number; equity: number };
    cashFlow: { operating: number; investing: number; financing: number; netChange: number };
  };
  recentActivity: AuditLog[];
}

export default function ExecutiveDashboard() {
  const { user, organization } = useAuth();
  const { dataRevision, setConflictDrawerOpen, pendingCount, status } = useSync();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [error, setError] = useState("");
  const cur = organization?.currency || "INR";

  const load = async () => {
    try {
      const res = await apiFetch<DashboardPayload>("/analytics/dashboard");
      setData(res);
      setError("");
    } catch {
      setError("Showing cached view — live analytics refresh automatically once connected.");
    }
  };

  useEffect(() => {
    if (user) void load();
  }, [user, dataRevision]);

  const kpis = data?.kpis;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Executive Command Center</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Unified real-time snapshot across CRM pipeline, ERP finance, inventory, support, and offline sync.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => void load()} className="btn-secondary py-1.5 text-xs">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh KPIs
          </button>
          <Link href="/crm/quotes" className="btn-primary py-1.5 text-xs">
            Convert Quote → Order <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          {error} ({status === "offline" ? `${pendingCount} offline mutation(s) queued` : "retrying"})
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Revenue Pipeline</span>
            <TrendingUp className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">{formatCompact(kpis?.pipelineValue || 0, cur)}</div>
          <div className="mt-1 text-xs text-slate-500">
            Weighted forecast: <span className="font-semibold text-indigo-600 dark:text-indigo-400">{formatCompact(kpis?.weightedForecast || 0, cur)}</span>
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Cash &amp; Monthly Recurring</span>
            <Wallet className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">{formatCompact(kpis?.cashBalance || 0, cur)}</div>
          <div className="mt-1 text-xs text-slate-500">
            MRR: <span className="font-semibold text-emerald-600 dark:text-emerald-400">{formatCompact(kpis?.mrrTotal || 0, cur)}/mo</span>
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Overdue Receivables</span>
            <CreditCard className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-600 dark:text-rose-400">
            {formatCompact(kpis?.overdueAmount || 0, cur)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {kpis?.overdueCount || 0} overdue AR invoice{kpis?.overdueCount === 1 ? "" : "s"}
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Inventory Valuation</span>
            <Boxes className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">{formatCompact(kpis?.stockValuation || 0, cur)}</div>
          <div className="mt-1 text-xs text-slate-500">
            <span className="font-semibold text-amber-600">{kpis?.lowStockCount || 0}</span> SKU(s) below reorder threshold
          </div>
        </div>
      </div>

      {/* Operational Alert Strip */}
      <div className="grid gap-4 md:grid-cols-3">
        <Link href="/crm/support" className="card-surface flex items-center justify-between p-4 transition hover:border-indigo-400">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-pink-100 p-2 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300">
              <Headphones className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs text-slate-500">Open Support Tickets</div>
              <div className="text-sm font-bold">
                {kpis?.openTicketCount || 0} Open •{" "}
                <span className="text-rose-600">{kpis?.breachedTicketCount || 0} SLA Breached</span>
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>

        <button
          onClick={() => setConflictDrawerOpen(true)}
          className="card-surface flex items-center justify-between p-4 text-left transition hover:border-amber-400"
        >
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-amber-100 p-2 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs text-slate-500">Sync Conflicts / Outbox</div>
              <div className="text-sm font-bold">
                {kpis?.openConflicts || 0} Conflict(s) • {pendingCount} Pending
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </button>

        <Link href="/governance/users" className="card-surface flex items-center justify-between p-4 transition hover:border-emerald-400">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-emerald-100 p-2 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs text-slate-500">Live Team Collaboration</div>
              <div className="text-sm font-bold">
                {kpis?.onlineUsers?.length || 1} Active WebSocket Session(s)
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>
      </div>

      {/* Charts */}
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="card-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Cash Flow &amp; Revenue Trend</h2>
              <p className="text-xs text-slate-500">6-month rolling inflow vs outflow ({cur})</p>
            </div>
            <Badge tone="emerald">Live GL</Badge>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.charts.cashFlowTrend || []}>
                <defs>
                  <linearGradient id="inflowGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="month" fontSize={11} />
                <YAxis fontSize={11} tickFormatter={(v) => formatCompact(Number(v), cur)} />
                <Tooltip formatter={(v) => formatCompact(Number(v), cur)} />
                <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#6366f1" fill="url(#revGrad)" strokeWidth={2} />
                <Area type="monotone" dataKey="inflow" name="Cash Inflow" stroke="#10b981" fill="url(#inflowGrad)" strokeWidth={2} />
                <Area type="monotone" dataKey="outflow" name="Outflow" stroke="#f43f5e" fill="transparent" strokeDasharray="4 4" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Pipeline Value by Deal Stage</h2>
              <p className="text-xs text-slate-500">Live CRM opportunities synced with ERP</p>
            </div>
            <Badge tone="indigo">Forecast</Badge>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.charts.pipelineByStage || []}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis dataKey="stage" fontSize={10} tickFormatter={(s) => String(s).replace("CLOSED_", "")} />
                <YAxis fontSize={11} tickFormatter={(v) => formatCompact(Number(v), cur)} />
                <Tooltip formatter={(v) => formatCompact(Number(v), cur)} />
                <Bar dataKey="value" name="Deal Value" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* End-to-End Flow + Stock + Recent Activity */}
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="card-surface p-5">
          <h2 className="text-sm font-semibold">Warehouse Stock Valuation</h2>
          <p className="mb-4 text-xs text-slate-500">Real-time multi-warehouse balance</p>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.charts.stockByWarehouse || []} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                <XAxis type="number" fontSize={10} tickFormatter={(v) => formatCompact(Number(v), cur)} />
                <YAxis type="category" dataKey="warehouse" width={110} fontSize={10} />
                <Tooltip formatter={(v) => formatCompact(Number(v), cur)} />
                <Bar dataKey="value" fill="#0ea5e9" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card-surface p-5 xl:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recent Immutable Activity Stream</h2>
            <Link href="/governance/audit" className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
              View Full Audit Trail →
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(data?.recentActivity || []).map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{log.actorName}</span>
                    <Badge tone={log.source === "OFFLINE_SYNC" ? "amber" : "indigo"}>{log.action}</Badge>
                    {log.source === "OFFLINE_SYNC" && <Badge tone="sky">Offline Synced</Badge>}
                  </div>
                  <p className="mt-0.5 truncate text-slate-500">{log.summary}</p>
                </div>
                <span className="shrink-0 text-[11px] text-slate-400">{formatDateTime(log.serverSyncTimestamp)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* End-to-End Lifecycle Diagram */}
      <div className="card-surface p-5">
        <h2 className="mb-3 text-sm font-semibold">Connected End-to-End Business Flow</h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {[
            { label: "CRM Lead", href: "/crm/contacts" },
            { label: "Opportunity", href: "/crm/pipeline" },
            { label: "Quote", href: "/crm/quotes" },
            { label: "ERP Sales Order", href: "/erp/operations" },
            { label: "Inventory Deduction", href: "/erp/inventory" },
            { label: "AR Invoice (GST)", href: "/erp/finance" },
            { label: "Payment", href: "/erp/finance" },
            { label: "General Ledger", href: "/erp/finance" },
          ].map((step, idx, arr) => (
            <React.Fragment key={step.label}>
              <Link
                href={step.href}
                className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 font-medium text-indigo-800 transition hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200"
              >
                {step.label}
              </Link>
              {idx < arr.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-slate-400" />}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}
