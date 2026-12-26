"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Boxes,
  Building2,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FileText,
  Headphones,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Users,
  Webhook,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type { ModuleKey } from "@shared/types";
import { ROLE_LABELS } from "@shared/rbac";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { useTheme } from "@/context/ThemeContext";
import { CommandPalette } from "./CommandPalette";
import { ConflictDrawer } from "./ConflictDrawer";
import { apiFetch } from "@/lib/api";

interface NavItem {
  label: string;
  href: string;
  module: ModuleKey;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Overview",
    items: [{ label: "Command Center", href: "/", module: "dashboard", icon: LayoutDashboard }],
  },
  {
    title: "CRM Suite",
    items: [
      { label: "Leads & Contacts", href: "/crm/contacts", module: "contacts", icon: Users },
      { label: "Sales Pipeline", href: "/crm/pipeline", module: "pipeline", icon: BarChart3 },
      { label: "Quotes & Orders", href: "/crm/quotes", module: "quotes", icon: FileText },
      { label: "Support Tickets", href: "/crm/support", module: "support", icon: Headphones },
      { label: "Marketing", href: "/crm/marketing", module: "marketing", icon: Megaphone },
    ],
  },
  {
    title: "ERP Suite",
    items: [
      { label: "Finance & Ledger", href: "/erp/finance", module: "finance", icon: CreditCard },
      { label: "Inventory & WMS", href: "/erp/inventory", module: "inventory", icon: Boxes },
      { label: "Procurement & POs", href: "/erp/procurement", module: "procurement", icon: ShoppingBag },
      { label: "Operations & BOM", href: "/erp/operations", module: "operations", icon: ClipboardList },
      { label: "HR & Payroll", href: "/erp/hr", module: "hr", icon: Building2 },
    ],
  },
  {
    title: "Governance",
    items: [
      { label: "Audit Trail", href: "/governance/audit", module: "audit", icon: ShieldCheck },
      { label: "Users & RBAC", href: "/governance/users", module: "users", icon: Users },
      { label: "Integrations", href: "/governance/integrations", module: "integrations", icon: Webhook },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, organization, loading, logout, can } = useAuth();
  const {
    status,
    pendingCount,
    conflicts,
    simulatedOffline,
    toggleSimulatedOffline,
    forceSync,
    setConflictDrawerOpen,
    toasts,
    dismissToast,
    onlineUsers,
    pushToast,
  } = useSync();
  const { theme, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mentionText, setMentionText] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!loading && !user && pathname !== "/login" && pathname !== "/offline") {
      router.replace("/login");
    }
  }, [loading, user, pathname, router]);

  // Public auth/offline routes render standalone
  if (pathname === "/login" || pathname === "/offline") {
    return <>{children}</>;
  }

  if (loading || !user) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <RefreshCw className="h-4 w-4 animate-spin text-indigo-600" />
          Initializing Nexora ERP &amp; CRM...
        </div>
      </div>
    );
  }

  const sendMention = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mentionText.trim()) return;
    try {
      await apiFetch("/governance/notifications/mention", {
        method: "POST",
        body: JSON.stringify({ message: mentionText, link: pathname }),
      });
      setMentionText("");
      setNotifOpen(false);
    } catch {
      pushToast("Offline", "Mentions require an active WebSocket connection.", "warning");
    }
  };

  const statusPill = () => {
    if (status === "conflict") {
      return (
        <button
          onClick={() => setConflictDrawerOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          Conflict Detected ({conflicts.length})
        </button>
      );
    }
    if (status === "syncing") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-300 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300">
          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          Syncing...
        </span>
      );
    }
    if (status === "offline") {
      return (
        <button
          onClick={() => setConflictDrawerOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300"
        >
          <WifiOff className="h-3.5 w-3.5" />
          Offline ({pendingCount} pending)
        </button>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300">
        <Wifi className="h-3.5 w-3.5" />
        Online (Synced)
      </span>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 font-bold text-white shadow-sm">
            N
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">Nexora</div>
            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">ERP &amp; CRM Suite</div>
          </div>
        </Link>
        <button
          className="rounded-lg p-1 text-slate-400 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mx-3 mt-3 rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60">
        <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
          {organization?.name || "Tenant Workspace"}
        </div>
        <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
          <span>{organization?.taxRegion}</span>
          <span className="font-mono">{organization?.currency}</span>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const allowed = group.items.filter((item) => can(item.module, "read"));
          if (!allowed.length) return null;
          return (
            <div key={group.title}>
              <div className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                {group.title}
              </div>
              <div className="space-y-0.5">
                {allowed.map((item) => {
                  const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                        active
                          ? "bg-indigo-600 text-white shadow-sm"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        <div className="flex items-center gap-2.5 rounded-lg px-2 py-2">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
            style={{ backgroundColor: user.avatarColor || "#4F46E5" }}
          >
            {user.name
              .split(" ")
              .map((n) => n[0])
              .join("")
              .slice(0, 2)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">{user.name}</div>
            <div className="truncate text-[11px] text-slate-500">{ROLE_LABELS[user.role]}</div>
          </div>
          <button
            onClick={() => {
              logout();
              router.replace("/login");
            }}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile / tablet drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] border-r border-slate-200 dark:border-slate-800">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 lg:px-6">
          <div className="flex items-center gap-2.5">
            <button
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              onClick={() => setPaletteOpen(true)}
              className="hidden items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 transition hover:border-indigo-400 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400 sm:flex sm:w-64 lg:w-80"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="flex-1 text-left">Search or jump to...</span>
              <kbd className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] dark:border-slate-700">
                Ctrl+K
              </kbd>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {statusPill()}

            <button
              onClick={() => void forceSync()}
              className="btn-secondary hidden py-1.5 text-xs sm:inline-flex"
              title="Manually flush Outbox and pull server deltas"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${status === "syncing" ? "animate-spin" : ""}`} />
              Force Sync
            </button>

            <button
              onClick={toggleSimulatedOffline}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                simulatedOffline
                  ? "border-amber-400 bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300"
                  : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
              title="Toggle offline simulation to test Outbox sync without disabling Wi-Fi"
            >
              {simulatedOffline ? "Go Online" : "Simulate Offline"}
            </button>

            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Collaboration and mentions"
              >
                <Bell className="h-4 w-4" />
                {onlineUsers.length > 0 && (
                  <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-emerald-500" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-11 z-40 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold">Live Presence &amp; @Mentions</span>
                    <span className="text-emerald-600 dark:text-emerald-400">{onlineUsers.length || 1} online</span>
                  </div>
                  <div className="mb-3 flex flex-wrap gap-1">
                    {(onlineUsers.length ? onlineUsers : [user.name]).map((u) => (
                      <span
                        key={u}
                        className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                      >
                        ● {u}
                      </span>
                    ))}
                  </div>
                  <form onSubmit={sendMention} className="flex gap-1.5">
                    <input
                      value={mentionText}
                      onChange={(e) => setMentionText(e.target.value)}
                      placeholder="Broadcast @mention alert..."
                      className="input-base py-1.5 text-xs"
                    />
                    <button type="submit" className="btn-primary px-2.5 py-1.5" aria-label="Send mention">
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </div>
              )}
            </div>

            <button
              onClick={toggleTheme}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle dark/light theme"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 lg:p-6">{children}</main>
      </div>

      {/* Overlays */}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <ConflictDrawer />

      {/* Live Toast Stack */}
      <div className="fixed bottom-4 right-4 z-50 flex w-80 max-w-[90vw] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur dark:border-slate-700 dark:bg-slate-900/95"
          >
            {t.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            ) : t.tone === "warning" || t.tone === "error" ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            ) : (
              <Bell className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t.title}</div>
              {t.description && <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{t.description}</div>}
            </div>
            <button onClick={() => dismissToast(t.id)} className="text-slate-400 hover:text-slate-600">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
