"use client";
import React, { useEffect, useState } from "react";
import { Plug, RefreshCw, Send, Webhook } from "lucide-react";
import type { WebhookDelivery, WebhookEndpoint } from "@shared/types";
import { useEntityData } from "@/hooks/useEntityData";
import { useSync } from "@/context/SyncContext";
import { apiFetch } from "@/lib/api";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, statusTone } from "@/components/ui/Badge";
import { formatDateTime } from "@/lib/utils";

interface AdapterStub {
  key: string;
  name: string;
  status: string;
  mode: string;
}

export default function IntegrationsPage() {
  const { pushToast, bumpRevision } = useSync();
  const endpoints = useEntityData<WebhookEndpoint>("webhooks");
  const deliveries = useEntityData<WebhookDelivery>("webhookDeliveries");
  const [adapters, setAdapters] = useState<AdapterStub[]>([]);

  useEffect(() => {
    apiFetch<{ adapters: AdapterStub[] }>("/governance/integrations/status")
      .then((r) => setAdapters(r.adapters))
      .catch(() => {});
  }, []);

  const testWebhook = async () => {
    try {
      await apiFetch("/governance/webhooks/test", {
        method: "POST",
        body: JSON.stringify({ event: "sales_order.created" }),
      });
      bumpRevision();
      pushToast("Webhook Dispatched", "Triggered test event across active endpoints.", "success");
    } catch (err) {
      pushToast("Failed", err instanceof Error ? err.message : "Could not dispatch", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Webhook className="h-6 w-6 text-indigo-500" /> Webhooks &amp; External Integrations
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Event-driven webhook dispatcher with retry queue and modular adapter stubs for email, payments, shipping, messaging, and accounting.
          </p>
        </div>
        <button onClick={() => void testWebhook()} className="btn-primary py-1.5 text-xs">
          <Send className="h-3.5 w-3.5" /> Dispatch Test Event
        </button>
      </div>

      {/* Modular External Adapters */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {adapters.map((a) => (
          <div key={a.key} className="card-surface p-4">
            <div className="flex items-center justify-between">
              <Plug className="h-4 w-4 text-indigo-500" />
              <Badge tone={a.status === "CONFIGURED" ? "emerald" : "sky"}>{a.status}</Badge>
            </div>
            <div className="mt-2.5 text-sm font-semibold">{a.name}</div>
            <div className="mt-0.5 text-xs text-slate-500">{a.mode}</div>
          </div>
        ))}
      </div>

      <DataTable
        title="Webhook Endpoints"
        data={endpoints.items}
        columns={[
          { key: "name", label: "Name", render: (r) => <span className="font-semibold">{r.name}</span> },
          { key: "url", label: "Target URL", render: (r) => <span className="font-mono text-xs">{r.url}</span> },
          { key: "events", label: "Events", render: (r) => <div className="flex flex-wrap gap-1">{r.events.map((ev) => <Badge key={ev}>{ev}</Badge>)}</div> },
          { key: "lastStatus", label: "Last HTTP", align: "center", render: (r) => <Badge tone={r.lastStatus === 200 ? "emerald" : "amber"}>{r.lastStatus || "—"}</Badge> },
          { key: "active", label: "State", render: (r) => <Badge tone={r.active ? "emerald" : "slate"}>{r.active ? "Active" : "Disabled"}</Badge> },
        ]}
      />

      <DataTable
        title="Webhook Delivery & Retry Queue"
        data={deliveries.items}
        columns={[
          { key: "webhookName", label: "Endpoint" },
          { key: "event", label: "Event", render: (r) => <span className="font-mono text-xs">{r.event}</span> },
          { key: "status", label: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
          { key: "attempts", label: "Attempts", align: "center" },
          { key: "httpStatus", label: "HTTP", align: "center" },
          { key: "createdAt", label: "Time", render: (r) => formatDateTime(r.createdAt) },
          {
            key: "retry",
            label: "Action",
            sortable: false,
            align: "right",
            render: (r) =>
              r.status !== "DELIVERED" ? (
                <button
                  onClick={async () => {
                    await apiFetch(`/governance/webhooks/deliveries/${r.id}/retry`, { method: "POST" });
                    bumpRevision();
                    pushToast("Retry Succeeded", `${r.webhookName} returned 200 OK.`, "success");
                  }}
                  className="btn-secondary py-1 text-xs"
                >
                  <RefreshCw className="h-3 w-3" /> Retry Now
                </button>
              ) : (
                <span className="text-xs text-slate-400">Delivered</span>
              ),
          },
        ]}
      />
    </div>
  );
}
