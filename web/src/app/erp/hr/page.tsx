"use client";
import React, { useState } from "react";
import { Check, X } from "lucide-react";
import type { Employee, ExpenseClaim, LeaveRequest, PayrollRun, ShiftSchedule } from "@shared/types";
import { useEntityData } from "@/hooks/useEntityData";
import { useAuth } from "@/context/AuthContext";
import { useSync } from "@/context/SyncContext";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, statusTone } from "@/components/ui/Badge";
import { formatCurrency, formatDate } from "@/lib/utils";

export default function HrPage() {
  const { user, organization, can } = useAuth();
  const { pushToast } = useSync();
  const cur = organization?.currency || "INR";

  const employees = useEntityData<Employee>("employees");
  const leaves = useEntityData<LeaveRequest>("leaveRequests");
  const shifts = useEntityData<ShiftSchedule>("shifts");
  const expenses = useEntityData<ExpenseClaim>("expenseClaims");
  const payroll = useEntityData<PayrollRun>("payrollRuns");

  const [tab, setTab] = useState<"directory" | "org" | "leave" | "shifts" | "expenses" | "payroll">("directory");

  const ceo = employees.items.find((e) => !e.managerId) || employees.items[0];
  const childrenOf = (id: string) => employees.items.filter((e) => e.managerId === id);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">HR, Attendance &amp; Payroll</h1>
        <p className="mt-1 text-sm text-slate-500">
          Employee directory, org chart, leave approvals, shift schedules, expense reimbursements, and payroll summary exports.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800">
        {[
          ["directory", `Directory (${employees.items.length})`],
          ["org", "Org Chart"],
          ["leave", `Leave (${leaves.items.length})`],
          ["shifts", `Shifts (${shifts.items.length})`],
          ["expenses", `Expenses (${expenses.items.length})`],
          ["payroll", `Payroll (${payroll.items.length})`],
        ].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k as typeof tab)} className={`border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? "border-indigo-600 text-indigo-600 dark:text-indigo-400" : "border-transparent text-slate-500"}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === "directory" && (
        <DataTable
          title="Employees"
          data={employees.items}
          columns={[
            { key: "employeeCode", label: "ID", render: (r) => <span className="font-mono text-xs font-semibold">{r.employeeCode}</span> },
            { key: "name", label: "Employee", render: (r) => <div><div className="font-semibold">{r.name}</div><div className="text-xs text-slate-500">{r.email}</div></div> },
            { key: "department", label: "Department", render: (r) => <Badge tone="indigo">{r.department}</Badge> },
            { key: "title", label: "Title" },
            { key: "location", label: "Location" },
            { key: "shift", label: "Shift" },
            { key: "attendancePct", label: "Attendance", align: "right", render: (r) => `${r.attendancePct}%` },
            { key: "status", label: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
          ]}
        />
      )}

      {tab === "org" && ceo && (
        <div className="card-surface overflow-x-auto p-6">
          <div className="flex flex-col items-center">
            <div className="rounded-xl border-2 border-indigo-500 bg-indigo-50 px-5 py-3 text-center dark:bg-indigo-500/15">
              <div className="text-sm font-bold">{ceo.name}</div>
              <div className="text-xs text-indigo-700 dark:text-indigo-300">{ceo.title}</div>
            </div>
            <div className="h-6 w-px bg-slate-300 dark:bg-slate-700" />
            <div className="flex flex-wrap justify-center gap-4">
              {childrenOf(ceo.id).map((mgr) => (
                <div key={mgr.id} className="flex flex-col items-center">
                  <div className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900">
                    <div className="text-xs font-bold">{mgr.name}</div>
                    <div className="text-[11px] text-slate-500">{mgr.title}</div>
                    <Badge tone="indigo" className="mt-1">{mgr.department}</Badge>
                  </div>
                  {childrenOf(mgr.id).length > 0 && (
                    <>
                      <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
                      <div className="flex gap-2">
                        {childrenOf(mgr.id).map((rep) => (
                          <div key={rep.id} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-center text-[11px] dark:border-slate-800 dark:bg-slate-950">
                            <div className="font-semibold">{rep.name}</div>
                            <div className="text-slate-500">{rep.title}</div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "leave" && (
        <DataTable
          title="Leave Requests"
          data={leaves.items}
          columns={[
            { key: "employeeName", label: "Employee" },
            { key: "department", label: "Dept" },
            { key: "leaveType", label: "Type", render: (r) => <Badge tone="sky">{r.leaveType}</Badge> },
            { key: "startDate", label: "From", render: (r) => formatDate(r.startDate) },
            { key: "days", label: "Days", align: "right" },
            { key: "reason", label: "Reason" },
            { key: "status", label: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
            {
              key: "actions",
              label: "Approval",
              sortable: false,
              align: "right",
              render: (r) =>
                r.status === "PENDING" && can("hr", "approve") ? (
                  <div className="flex justify-end gap-1">
                    <button onClick={() => { void leaves.updateItem(r.id, { status: "APPROVED", approvedBy: user?.name }); pushToast("Leave Approved", r.employeeName, "success"); }} className="rounded bg-emerald-600 p-1 text-white"><Check className="h-3.5 w-3.5" /></button>
                    <button onClick={() => { void leaves.updateItem(r.id, { status: "REJECTED" }); pushToast("Leave Rejected", r.employeeName, "warning"); }} className="rounded bg-rose-600 p-1 text-white"><X className="h-3.5 w-3.5" /></button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">{r.approvedBy || "—"}</span>
                ),
            },
          ]}
        />
      )}

      {tab === "shifts" && (
        <DataTable
          title="Shift Schedules"
          data={shifts.items}
          columns={[
            { key: "employeeName", label: "Employee" },
            { key: "shiftName", label: "Shift", render: (r) => <Badge tone="purple">{r.shiftName}</Badge> },
            { key: "startTime", label: "Start" },
            { key: "endTime", label: "End" },
            { key: "workDays", label: "Days" },
            { key: "location", label: "Location" },
          ]}
        />
      )}

      {tab === "expenses" && (
        <DataTable
          title="Expense Claims"
          data={expenses.items}
          columns={[
            { key: "claimNumber", label: "Claim #", render: (r) => <span className="font-mono font-semibold">{r.claimNumber}</span> },
            { key: "employeeName", label: "Employee" },
            { key: "category", label: "Category", render: (r) => <Badge tone="sky">{r.category}</Badge> },
            { key: "description", label: "Description" },
            { key: "amount", label: "Amount", align: "right", render: (r) => <span className="font-semibold">{formatCurrency(r.amount, cur)}</span> },
            { key: "status", label: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
          ]}
        />
      )}

      {tab === "payroll" && (
        <DataTable
          title="Payroll Runs"
          data={payroll.items}
          columns={[
            { key: "period", label: "Period", render: (r) => <span className="font-semibold">{r.period}</span> },
            { key: "payDate", label: "Pay Date", render: (r) => formatDate(r.payDate) },
            { key: "employeeCount", label: "Headcount", align: "right" },
            { key: "grossTotal", label: "Gross", align: "right", render: (r) => formatCurrency(r.grossTotal, cur) },
            { key: "deductionsTotal", label: "Deductions", align: "right", render: (r) => formatCurrency(r.deductionsTotal, cur) },
            { key: "netTotal", label: "Net Pay", align: "right", render: (r) => <span className="font-bold text-emerald-600">{formatCurrency(r.netTotal, cur)}</span> },
            { key: "status", label: "Status", render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
          ]}
        />
      )}
    </div>
  );
}
