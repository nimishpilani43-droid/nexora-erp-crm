import React from "react";
import { cn } from "@/lib/utils";

type Tone = "slate" | "indigo" | "emerald" | "amber" | "rose" | "sky" | "purple";

const TONE_MAP: Record<Tone, string> = {
  slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  indigo: "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
  emerald: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  rose: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  sky: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  purple: "bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300",
};

export function Badge({
  children,
  tone = "slate",
  className,
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        TONE_MAP[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function statusTone(status: string): Tone {
  const s = (status || "").toUpperCase();
  if (["PAID", "CLOSED_WON", "APPROVED", "ACCEPTED", "CONVERTED", "DELIVERED", "MATCHED", "COMPLETED", "DISBURSED", "RESOLVED", "ACTIVE", "RECONCILED", "CUSTOMER"].includes(s)) return "emerald";
  if (["PENDING", "PENDING_APPROVAL", "IN_PROGRESS", "PICKED", "PACKED", "SHIPPED", "PARTIAL", "PARTIALLY_RECEIVED", "SENT", "PROPOSAL", "NEGOTIATION", "MQL", "SQL", "RETRYING", "ON_LEAVE", "HIGH"].includes(s)) return "amber";
  if (["OVERDUE", "REJECTED", "CLOSED_LOST", "CANCELLED", "URGENT", "FAILED", "VOID", "CHURNED", "DISCREPANCY"].includes(s)) return "rose";
  if (["ISSUED", "QUALIFIED", "OPEN", "RECEIVED", "INBOUND"].includes(s)) return "sky";
  if (["DISCOVERY", "LEAD", "DRAFT", "TODO"].includes(s)) return "indigo";
  return "slate";
}
