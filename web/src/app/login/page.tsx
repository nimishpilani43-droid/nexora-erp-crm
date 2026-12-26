"use client";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, RefreshCw, ShieldCheck, Wifi } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";

interface DemoAccount {
  email: string;
  name: string;
  role: string;
  title: string;
  organizationName: string;
}

export default function LoginPage() {
  const router = useRouter();
  const { login, user } = useAuth();
  const [email, setEmail] = useState("admin@nexora.io");
  const [password, setPassword] = useState("password123");
  const [totpCode, setTotpCode] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [demos, setDemos] = useState<DemoAccount[]>([]);

  useEffect(() => {
    if (user) router.replace("/");
  }, [user, router]);

  useEffect(() => {
    apiFetch<{ items: DemoAccount[] }>("/auth/demo-accounts")
      .then((res) => setDemos(res.items))
      .catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await login(email, password, mfaRequired ? totpCode : undefined);
      if (res.mfaRequired) {
        setMfaRequired(true);
      } else {
        router.replace("/");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 px-4 py-10 text-slate-100">
      <div className="grid w-full max-w-4xl gap-6 md:grid-cols-5">
        {/* Branding & Offline Highlight */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur md:col-span-2">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-sky-400 text-xl font-bold text-white shadow-lg">
                N
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight">Nexora ERP &amp; CRM</h1>
                <p className="text-xs text-slate-300">Unified Enterprise Operating System</p>
              </div>
            </div>
            <p className="mt-6 text-sm leading-relaxed text-slate-300">
              Offline-first Progressive Web App powered by IndexedDB Outbox syncing, real-time WebSockets, granular RBAC, and end-to-end CRM-to-Ledger automation.
            </p>
            <div className="mt-6 space-y-3 text-xs text-slate-300">
              <div className="flex items-center gap-2">
                <Wifi className="h-4 w-4 text-emerald-400" />
                Live WebSocket sync &amp; automatic reconnect
              </div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-indigo-400" />
                7-Role RBAC + Multi-tenant scoping + Audit trail
              </div>
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-sky-400" />
                JWT auth with optional TOTP MFA (demo: 123456)
              </div>
            </div>
          </div>
          <div className="mt-8 border-t border-white/10 pt-4 text-[11px] text-slate-400">
            Demo password for all accounts: <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">password123</code>
          </div>
        </div>

        {/* Sign-in Form */}
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-slate-900 shadow-2xl md:col-span-3">
          <h2 className="text-lg font-semibold">Sign in to your workspace</h2>
          <p className="mt-1 text-xs text-slate-500">Choose a role-scoped demo account or enter credentials below.</p>

          <form onSubmit={submit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            {mfaRequired && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  6-Digit MFA Verification Code (demo: 123456)
                </label>
                <input
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-lg border border-indigo-400 px-3 py-2 font-mono text-sm tracking-widest focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>
            )}
            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}
            <button type="submit" disabled={busy} className="btn-primary w-full py-2.5">
              {busy && <RefreshCw className="h-4 w-4 animate-spin" />}
              {mfaRequired ? "Verify MFA & Enter" : "Sign In"}
            </button>
          </form>

          {demos.length > 0 && (
            <div className="mt-6">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Quick-Fill Role Accounts
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {demos.slice(0, 6).map((d) => (
                  <button
                    key={d.email}
                    type="button"
                    onClick={() => {
                      setEmail(d.email);
                      setPassword("password123");
                      setMfaRequired(false);
                    }}
                    className={`rounded-lg border px-2.5 py-2 text-left text-[11px] transition ${
                      email === d.email
                        ? "border-indigo-500 bg-indigo-50 text-indigo-800"
                        : "border-slate-200 hover:border-indigo-300 hover:bg-slate-50"
                    }`}
                  >
                    <div className="font-semibold">{d.role}</div>
                    <div className="truncate text-slate-500">{d.name}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
