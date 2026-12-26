"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Database, RefreshCw, WifiOff } from "lucide-react";
import { offlineDb } from "@/lib/offline/db";
import type { SyncMutation } from "@shared/types";
import { useSync } from "@/context/SyncContext";

export default function OfflinePage() {
  const { forceSync, isOnline } = useSync();
  const [cachedCount, setCachedCount] = useState(0);
  const [outbox, setOutbox] = useState<SyncMutation[]>([]);

  useEffect(() => {
    void offlineDb.entities.count().then(setCachedCount);
    void offlineDb.outbox.toArray().then(setOutbox);
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-950">
      <div className="card-surface w-full max-w-lg p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
          <WifiOff className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold">Offline Workspace Ready</h1>
        <p className="mt-2 text-sm text-slate-500">
          {isOnline
            ? "Connection has been restored! You can sync your queued edits now."
            : "You are offline. Nexora's Service Worker and IndexedDB cache allow you to keep browsing and queuing edits seamlessly."}
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3 text-left">
          <div className="rounded-lg border p-3 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Database className="h-3.5 w-3.5" /> Cached Records
            </div>
            <div className="mt-1 text-xl font-bold">{cachedCount}</div>
          </div>
          <div className="rounded-lg border p-3 dark:border-slate-800">
            <div className="text-xs text-slate-500">Pending Outbox</div>
            <div className="mt-1 text-xl font-bold text-amber-600">{outbox.length}</div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-3">
          <button onClick={() => void forceSync()} className="btn-primary">
            <RefreshCw className="h-4 w-4" /> Retry Sync
          </button>
          <Link href="/" className="btn-secondary">
            Return to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
