"use client";
import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  Boxes,
  Building2,
  ClipboardList,
  CreditCard,
  FileText,
  Headphones,
  LayoutDashboard,
  Megaphone,
  Moon,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Users,
  Webhook,
  WifiOff,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useSync } from "@/context/SyncContext";
import { offlineDb } from "@/lib/offline/db";

interface PaletteItem {
  id: string;
  label: string;
  group: string;
  subtitle?: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { toggleTheme } = useTheme();
  const { forceSync, toggleSimulatedOffline, setConflictDrawerOpen } = useSync();
  const [query, setQuery] = useState("");
  const [recordHits, setRecordHits] = useState<PaletteItem[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) onClose();
      } else if (e.key === "Escape" && open) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Search offline IndexedDB cache live!
  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setRecordHits([]);
      return;
    }
    const q = query.toLowerCase();
    void offlineDb.entities.toArray().then((rows) => {
      const hits: PaletteItem[] = [];
      for (const r of rows) {
        if (r.deletedAt) continue;
        const label = String(
          r.data.name ||
            r.data.title ||
            r.data.invoiceNumber ||
            r.data.quoteNumber ||
            r.data.orderNumber ||
            r.data.sku ||
            r.data.ticketNumber ||
            (r.data.firstName ? `${r.data.firstName} ${r.data.lastName || ""}`.trim() : "")
        );
        if (!label || !label.toLowerCase().includes(q)) continue;
        const href =
          r.entityType === "contacts" || r.entityType === "companies"
            ? "/crm/contacts"
            : r.entityType === "opportunities"
            ? "/crm/pipeline"
            : r.entityType === "quotes"
            ? "/crm/quotes"
            : r.entityType === "tickets"
            ? "/crm/support"
            : r.entityType === "invoices" || r.entityType === "payments"
            ? "/erp/finance"
            : r.entityType === "products" || r.entityType === "stockLevels"
            ? "/erp/inventory"
            : r.entityType === "purchaseOrders" || r.entityType === "vendors"
            ? "/erp/procurement"
            : r.entityType === "salesOrders"
            ? "/erp/operations"
            : r.entityType === "employees"
            ? "/erp/hr"
            : "/";
        hits.push({
          id: r.pk,
          label,
          group: "Offline Index Results",
          subtitle: r.entityType,
          icon: <Search className="h-4 w-4 text-slate-400" />,
          run: () => router.push(href),
        });
        if (hits.length >= 6) break;
      }
      setRecordHits(hits);
    });
  }, [open, query, router]);

  const staticItems = useMemo<PaletteItem[]>(
    () => [
      { id: "nav-dash", label: "Executive Command Center", group: "Navigate", icon: <LayoutDashboard className="h-4 w-4" />, run: () => router.push("/") },
      { id: "nav-cnt", label: "CRM • Leads & Contacts (Customer 360°)", group: "Navigate", icon: <Users className="h-4 w-4" />, run: () => router.push("/crm/contacts") },
      { id: "nav-pipe", label: "CRM • Sales Pipeline & Kanban", group: "Navigate", icon: <BarChart3 className="h-4 w-4" />, run: () => router.push("/crm/pipeline") },
      { id: "nav-qt", label: "CRM • Quotes & 1-Click Order Conversion", group: "Navigate", icon: <FileText className="h-4 w-4" />, run: () => router.push("/crm/quotes") },
      { id: "nav-sup", label: "CRM • Support Tickets & SLA Queue", group: "Navigate", icon: <Headphones className="h-4 w-4" />, run: () => router.push("/crm/support") },
      { id: "nav-mkt", label: "CRM • Marketing & Automation", group: "Navigate", icon: <Megaphone className="h-4 w-4" />, run: () => router.push("/crm/marketing") },
      { id: "nav-fin", label: "ERP • Finance, GL, GST & Reports", group: "Navigate", icon: <CreditCard className="h-4 w-4" />, run: () => router.push("/erp/finance") },
      { id: "nav-inv", label: "ERP • Inventory, Warehouses & Cycle Counts", group: "Navigate", icon: <Boxes className="h-4 w-4" />, run: () => router.push("/erp/inventory") },
      { id: "nav-prc", label: "ERP • Procurement, POs, GRNs & 3-Way Match", group: "Navigate", icon: <ShoppingBag className="h-4 w-4" />, run: () => router.push("/erp/procurement") },
      { id: "nav-ops", label: "ERP • Operations, Fulfillment & BOM", group: "Navigate", icon: <ClipboardList className="h-4 w-4" />, run: () => router.push("/erp/operations") },
      { id: "nav-hr", label: "ERP • HR, Org Chart, Leave & Payroll", group: "Navigate", icon: <Building2 className="h-4 w-4" />, run: () => router.push("/erp/hr") },
      { id: "nav-aud", label: "Governance • Immutable Audit Trail", group: "Navigate", icon: <ShieldCheck className="h-4 w-4" />, run: () => router.push("/governance/audit") },
      { id: "nav-usr", label: "Governance • Users, RBAC & Multi-Tenant", group: "Navigate", icon: <Users className="h-4 w-4" />, run: () => router.push("/governance/users") },
      { id: "nav-int", label: "Governance • Webhooks & Integrations", group: "Navigate", icon: <Webhook className="h-4 w-4" />, run: () => router.push("/governance/integrations") },
      { id: "act-sync", label: "Force Sync Outbox Now", group: "Actions", icon: <RefreshCw className="h-4 w-4" />, run: () => void forceSync() },
      { id: "act-off", label: "Toggle Simulated Offline Mode", group: "Actions", icon: <WifiOff className="h-4 w-4" />, run: () => toggleSimulatedOffline() },
      { id: "act-cnf", label: "Open Conflict Review Drawer", group: "Actions", icon: <ShieldCheck className="h-4 w-4" />, run: () => setConflictDrawerOpen(true) },
      { id: "act-thm", label: "Toggle Dark / Light Mode", group: "Actions", icon: <Moon className="h-4 w-4" />, run: () => toggleTheme() },
    ],
    [router, forceSync, toggleSimulatedOffline, setConflictDrawerOpen, toggleTheme]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filteredNav = q
      ? staticItems.filter((i) => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q))
      : staticItems;
    return [...recordHits, ...filteredNav];
  }, [query, staticItems, recordHits]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 px-4 pt-20 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Command palette"
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to module, run action, or search offline IndexedDB records..."
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
          <kbd className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:border-slate-700">
            ESC
          </kbd>
        </div>
        <div className="max-h-96 overflow-y-auto p-2">
          {visible.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">No commands or records found.</p>
          ) : (
            visible.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  item.run();
                  setQuery("");
                  onClose();
                }}
                className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-indigo-300"
              >
                <span className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="shrink-0 text-[11px] text-slate-400">{item.subtitle || item.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
