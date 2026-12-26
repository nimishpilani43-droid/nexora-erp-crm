export function exportToCsv<T extends Record<string, unknown>>(
  filename: string,
  rows: T[],
  columns?: { key: keyof T; label: string }[]
): void {
  if (!rows.length) return;
  const cols =
    columns ||
    Object.keys(rows[0])
      .filter((k) => !["organizationId", "deletedAt", "createdBy", "updatedBy"].includes(k))
      .map((k) => ({ key: k as keyof T, label: k }));

  const escape = (val: unknown) => {
    const str = val === null || val === undefined ? "" : typeof val === "object" ? JSON.stringify(val) : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };

  const lines = [
    cols.map((c) => escape(c.label)).join(","),
    ...rows.map((r) => cols.map((c) => escape(r[c.key])).join(",")),
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportToPdfPrint<T extends Record<string, unknown>>(
  title: string,
  rows: T[],
  columns: { key: keyof T; label: string }[]
): void {
  const win = window.open("", "_blank", "width=1024,height=720");
  if (!win) {
    window.print();
    return;
  }
  const head = columns.map((c) => `<th>${String(c.label)}</th>`).join("");
  const body = rows
    .map(
      (r) =>
        `<tr>${columns
          .map((c) => `<td>${r[c.key] === undefined || r[c.key] === null ? "" : String(r[c.key])}</td>`)
          .join("")}</tr>`
    )
    .join("");
  win.document.write(`<!doctype html><html><head><title>${title}</title>
    <style>
      body{font-family:Inter,system-ui,sans-serif;padding:28px;color:#0f172a}
      h1{font-size:20px;margin:0 0 4px}
      .meta{font-size:12px;color:#64748b;margin-bottom:18px}
      table{width:100%;border-collapse:collapse;font-size:12px}
      th,td{border:1px solid #cbd5e1;padding:7px 9px;text-align:left}
      th{background:#f1f5f9;font-weight:600}
    </style></head><body>
    <h1>${title}</h1>
    <div class="meta">Nexora ERP & CRM • Exported ${new Date().toLocaleString()} • ${rows.length} rows</div>
    <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
    <script>window.onload=()=>setTimeout(()=>window.print(),200);</script>
  </body></html>`);
  win.document.close();
}

export function parseCsvFile(file: File): Promise<Record<string, string>[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        resolve([]);
        return;
      }
      const headers = lines[0].split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
      const rows = lines.slice(1).map((line) => {
        const vals = line.split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
        const obj: Record<string, string> = {};
        headers.forEach((h, i) => {
          obj[h] = vals[i] || "";
        });
        return obj;
      });
      resolve(rows);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}
