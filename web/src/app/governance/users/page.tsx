"use client";
import React, { useEffect, useState } from "react";
import { Lock, Plus, Shield } from "lucide-react";
import type { ModuleKey, Organization, PublicUser, Role } from "@shared/types";
import { ROLE_LABELS, ROLE_MATRIX } from "@shared/rbac";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { DataTable } from "@/components/ui/DataTable";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Overlay";

const ROLES: Role[] = ["ADMIN", "SALES", "FINANCE", "WAREHOUSE", "SUPPORT", "HR", "READ_ONLY"];
const MODULES: ModuleKey[] = ["dashboard", "contacts", "pipeline", "quotes", "support", "marketing", "finance", "inventory", "procurement", "operations", "hr", "audit", "users", "integrations"];

export default function UsersRbacPage() {
  const { user, refreshUser, can } = useAuth();
  const { pushToast } = useSync();
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", role: "SALES" as Role, department: "Sales", title: "Account Executive" });

  const load = async () => {
    try {
      const [u, o] = await Promise.all([
        apiFetch<{ items: PublicUser[] }>("/auth/users"),
        apiFetch<{ items: Organization[] }>("/auth/organizations"),
      ]);
      setUsers(u.items);
      setOrgs(o.items);
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const toggleMfa = async () => {
    try {
      const res = await apiFetch<{ mfaEnabled: boolean }>("/auth/mfa/toggle", { method: "POST" });
      await refreshUser();
      await load();
      pushToast(res.mfaEnabled ? "MFA Enabled" : "MFA Disabled", res.mfaEnabled ? "Use demo TOTP code 123456 on next sign-in." : "Single-factor login active.", "success");
    } catch (err) {
      pushToast("Error", err instanceof Error ? err.message : "Failed toggling MFA", "error");
    }
  };

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/auth/users", { method: "POST", body: JSON.stringify(form) });
      setInviteOpen(false);
      await load();
      pushToast("User Invited", `${form.email} added to current tenant.`, "success");
    } catch (err) {
      pushToast("Error", err instanceof Error ? err.message : "Invite failed", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Users, RBAC &amp; Multi-Tenancy</h1>
          <p className="mt-1 text-sm text-slate-500">
            Role-based access control across 7 roles, optional TOTP MFA, and strict `organization_id` tenant scoping.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => void toggleMfa()} className="btn-secondary py-1.5 text-xs">
            <Lock className="h-3.5 w-3.5" />
            {user?.mfaEnabled ? "Disable My MFA" : "Enable My MFA"}
          </button>
          {can("users", "create") && (
            <button onClick={() => setInviteOpen(true)} className="btn-primary py-1.5 text-xs">
              <Plus className="h-3.5 w-3.5" /> Invite User
            </button>
          )}
        </div>
      </div>

      <DataTable
        title="Tenant Users"
        data={users}
        columns={[
          { key: "name", label: "User", render: (r) => <div><div className="font-semibold">{r.name}</div><div className="text-xs text-slate-500">{r.email}</div></div> },
          { key: "role", label: "Role", render: (r) => <Badge tone="indigo">{ROLE_LABELS[r.role]}</Badge> },
          { key: "department", label: "Department" },
          { key: "title", label: "Title" },
          { key: "mfaEnabled", label: "MFA", render: (r) => <Badge tone={r.mfaEnabled ? "emerald" : "slate"}>{r.mfaEnabled ? "Enabled" : "Optional"}</Badge> },
        ]}
      />

      <div className="card-surface overflow-x-auto p-5">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <Shield className="h-4 w-4 text-indigo-500" /> RBAC Permission Matrix
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b dark:border-slate-800">
              <th className="py-2 pr-3 text-left font-semibold">Module</th>
              {ROLES.map((role) => (
                <th key={role} className="px-2 py-2 text-center font-semibold">{role}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {MODULES.map((m) => (
              <tr key={m}>
                <td className="py-2 pr-3 font-mono font-medium capitalize">{m}</td>
                {ROLES.map((role) => {
                  const perms = ROLE_MATRIX[role][m] || [];
                  return (
                    <td key={role} className="px-2 py-2 text-center">
                      {perms.length === 0 ? (
                        <span className="text-slate-300 dark:text-slate-700">—</span>
                      ) : perms.length >= 6 ? (
                        <Badge tone="emerald">Full</Badge>
                      ) : perms.includes("approve") ? (
                        <Badge tone="indigo">RWA</Badge>
                      ) : perms.includes("update") ? (
                        <Badge tone="sky">RW</Badge>
                      ) : (
                        <Badge tone="slate">Read</Badge>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {orgs.map((o) => (
          <div key={o.id} className="card-surface p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">{o.name}</span>
              <Badge tone="purple">{o.plan}</Badge>
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-slate-500">
              <span>Tenant ID: <code className="font-mono">{o.id}</code></span>
              <span>Currency: <strong>{o.currency}</strong></span>
              <span>Tax: <strong>{o.taxRegion}</strong></span>
            </div>
          </div>
        ))}
      </div>

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite User to Tenant">
        <form onSubmit={invite} className="space-y-3">
          <div><label className="mb-1 block text-xs font-medium">Full Name</label><input required className="input-base" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><label className="mb-1 block text-xs font-medium">Work Email</label><input required type="email" className="input-base" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-xs font-medium">Role</label><select className="input-base" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></div>
            <div><label className="mb-1 block text-xs font-medium">Department</label><input className="input-base" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setInviteOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Send Invite</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
