# Nexora ERP & CRM — Offline-First Enterprise Platform

[![Download macOS DMG](https://img.shields.io/badge/Download-macOS%20(.dmg)-000000?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/nimishpilani43-droid/nexora-erp-crm/releases/latest/download/Nexora-ERP-CRM-macOS.dmg)
[![Download for Windows](https://img.shields.io/badge/Download-Windows%20(.bat)-0078D4?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/nimishpilani43-droid/nexora-erp-crm/releases/latest/download/Nexora-Setup-Windows.bat)
[![Latest Release](https://img.shields.io/github/v/release/nimishpilani43-droid/nexora-erp-crm?style=for-the-badge&label=Releases)](https://github.com/nimishpilani43-droid/nexora-erp-crm/releases/latest)

A production-grade, unified **ERP (Enterprise Resource Planning) & CRM (Customer Relationship Management)** Progressive Web App (PWA) with an **offline-first IndexedDB + Service Worker architecture**, **real-time WebSocket synchronization**, **7-role RBAC**, **multi-tenant isolation**, and a **PostgreSQL + Prisma** schema.

## One-Click Download & Install (Windows & macOS)

> The installers automatically check for Node.js (installing via Homebrew on macOS or `winget` on Windows if missing), install dependencies, build production bundles, create a **Desktop shortcut**, and open the app at `http://localhost:3000`.

### macOS (Apple Silicon & Intel)
- **Direct DMG download:** [`Nexora-ERP-CRM-macOS.dmg`](https://github.com/nimishpilani43-droid/nexora-erp-crm/releases/latest/download/Nexora-ERP-CRM-macOS.dmg) — open the `.dmg`, drag **Nexora ERP & CRM.app** into **Applications**, and launch (first time: right-click → **Open** if Gatekeeper prompts).
- **One-click script:** [`Nexora-Setup-Mac.command`](https://github.com/nimishpilani43-droid/nexora-erp-crm/releases/latest/download/Nexora-Setup-Mac.command)
- **Full bundle zip:** [`nexora-erp-crm-macos.zip`](https://github.com/nimishpilani43-droid/nexora-erp-crm/releases/latest/download/nexora-erp-crm-macos.zip)
- **One-line Terminal:**
  ```bash
  curl -fsSL https://raw.githubusercontent.com/nimishpilani43-droid/nexora-erp-crm/main/installers/Nexora-Mac.sh | bash
  ```

### Windows (10 / 11)
- **Installer download:** [`Nexora-Setup-Windows.bat`](https://github.com/nimishpilani43-droid/nexora-erp-crm/releases/latest/download/Nexora-Setup-Windows.bat) — double-click to install & launch!
- **Full bundle zip:** [`nexora-erp-crm-windows.zip`](https://github.com/nimishpilani43-droid/nexora-erp-crm/releases/latest/download/nexora-erp-crm-windows.zip) — unzip and run `START-NEXORA.bat`.
- **One-line PowerShell:**
  ```powershell
  irm https://raw.githubusercontent.com/nimishpilani43-droid/nexora-erp-crm/main/installers/Nexora-Windows.ps1 | iex
  ```

## Architecture Overview

```
nexora-erp-crm/
├── docker-compose.yml            # PostgreSQL 16 service
├── .env.example                  # All environment variables
├── prisma/
│   ├── schema.prisma             # Multi-tenant PostgreSQL schema (org-scoped + optimistic versioning)
│   ├── migrations/               # Strict SQL migration DDL
│   └── seed.ts                   # Enterprise demo seed script
├── shared/
│   ├── types.ts                  # Shared CRM, ERP, Sync, Conflict, Audit & WS domain types
│   └── rbac.ts                   # Shared 7-role RBAC permission matrix
├── server/                       # Node.js / Express REST + ws WebSocket API (port 4000)
│   └── src/
│       ├── index.ts              # HTTP + WebSocket entrypoint
│       ├── auth.ts               # scrypt passwords, JWT, optional TOTP MFA, RBAC middleware
│       ├── db/                   # Persistent local JSON adapter (default) + seed dataset
│       ├── ws/hub.ts             # Multi-tenant WebSocket hub (live updates, presence, @mentions)
│       ├── services/
│       │   ├── syncEngine.ts     # Idempotent outbox push, LWW field-level merge, critical conflicts
│       │   ├── workflowService.ts# Quote → SO → Stock Deduction → Invoice → Payment → GL Ledger
│       │   ├── auditService.ts   # Immutable audit trail (offline vs server sync timestamps)
│       │   └── webhookService.ts # Webhook dispatcher with retry queue
│       └── routes/               # auth, entities, workflows, analytics, sync, governance
└── web/                          # Next.js 15 / React 19 / Tailwind CSS PWA (port 3000)
    ├── public/
    │   ├── manifest.json         # Installable PWA manifest
    │   ├── sw.js                 # Service Worker (shell, static assets, API cache, BG sync)
    │   └── icons/nexora-icon.svg
    └── src/
        ├── lib/offline/          # Dexie.js IndexedDB store + CSV/PDF import/export
        ├── context/              # ThemeContext, AuthContext (RBAC), SyncContext (WS + Outbox)
        ├── hooks/useEntityData.ts# Optimistic offline-first CRUD hook
        ├── components/           # AppShell, TopBar, CommandPalette (Ctrl+K), ConflictDrawer, DataTable, QR SVG
        └── app/                  # Dashboard, Login, Offline, 5 CRM modules, 5 ERP modules, 3 Governance pages
```

## Quick Start (Zero-Config Local Mode)

The API server ships with an atomic local persistent database store (`./data/nexora-db.json`) pre-seeded with realistic multi-tenant demo data so you can run the entire platform immediately—no external database setup required.

```bash
# 1. Install dependencies
npm run install:all

# 2. Start API + WebSocket server (port 4000)
npm run dev:server

# 3. In a second terminal, start Next.js PWA (port 3000)
npm run dev:web
```

Open `http://localhost:3000` and sign in with any demo account (password: **`password123`**):

| Role | Email | Tenant |
|---|---|---|
| Admin (Full Access) | `admin@nexora.io` | Nexora Industries Pvt. Ltd. (`INR`, IN-GST) |
| Sales Manager | `sales@nexora.io` | Nexora Industries Pvt. Ltd. |
| Finance Controller | `finance@nexora.io` | Nexora Industries Pvt. Ltd. |
| Warehouse Lead | `warehouse@nexora.io` | Nexora Industries Pvt. Ltd. |
| Support Agent | `support@nexora.io` | Nexora Industries Pvt. Ltd. |
| HR Specialist | `hr@nexora.io` | Nexora Industries Pvt. Ltd. |
| Read-Only Auditor | `auditor@nexora.io` | Nexora Industries Pvt. Ltd. |
| Second Tenant Admin | `admin@helios.io` | Helios Manufacturing LLC (`USD`) |

> **Optional MFA:** Toggle MFA on under **Governance → Users & RBAC**. In non-production mode, demo TOTP code **`123456`** is accepted.

## PostgreSQL + Prisma Setup

```bash
# 1. Start PostgreSQL 16
docker compose up -d

# 2. Configure .env from .env.example (set USE_POSTGRES="true")
cp .env.example .env

# 3. Generate Prisma Client, apply migrations, and seed
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

## Flagship End-to-End Business Flow

1. **CRM Leads & Contacts** (`/crm/contacts`): Browse Customer 360° profiles, duplicate detection, custom fields, and log offline calls.
2. **Sales Pipeline** (`/crm/pipeline`): Drag-and-drop deals across stages with live weighted forecasting.
3. **Quotes → 1-Click Conversion** (`/crm/quotes`): Click **Convert → SO + Invoice** on `QT-2026-1001`. In one atomic step, Nexora:
   - Creates an **ERP Sales Order** (`SO-...`)
   - **Deducts warehouse inventory** & logs stock movements (fires low-stock alerts if below reorder level)
   - Issues a **GST-compliant AR Invoice** (`INV-...`) with CGST/SGST breakdown
   - Posts a balanced **double-entry General Ledger Journal Entry** (`Dr AR / Cr Revenue / Cr GST Output`)
   - Marks the linked CRM Opportunity `CLOSED_WON` and dispatches webhooks + WebSocket broadcasts
4. **Operations Fulfillment** (`/erp/operations`): Advance Sales Orders through `Pending → Picked → Packed → Shipped → Delivered`.
5. **Finance & Reconciliation** (`/erp/finance`): Record payments (auto-posts `Dr Cash / Cr AR`), reconcile bank transactions, and view live **P&L**, **Balance Sheet**, and **Cash Flow** statements.
6. **Procurement 3-Way Match** (`/erp/procurement`): Click **Receive GRN & Match** on `PO-2026-502` to generate the GRN, increment warehouse stock, generate the AP Bill, and complete 3-way matching.

## Offline-First Simulation & Conflict Resolution Testing

1. Click **`Simulate Offline`** in the top navigation bar (no need to disconnect Wi-Fi). Notice the status pill changes to **`Offline (0 pending)`**.
2. Create a contact, log a call, draft an invoice, or record a **Floor Cycle Count** under `/erp/inventory`. All updates appear instantly (**Optimistic UI**) and are queued in the persistent **IndexedDB Outbox** (`nexora_erp_crm_v1.outbox`).
3. Reload the browser while offline—the Service Worker serves the cached app shell and Dexie serves your queued records.
4. Click **`Go Online`** (or **`Force Sync`**). Nexora flushes the Outbox with idempotent UUIDs, pulls server deltas, and logs both `offlineTimestamp` and `serverSyncTimestamp` in **Governance → Audit Trail**.
5. To test **Critical Conflict Review**, click the top status pill (or `Ctrl+K` → **Open Conflict Review Drawer**) to inspect the seeded `NXR-RDR-210` stock conflict—or click **+ Simulate Conflict**—and resolve with **Keep Client**, **Keep Server**, or **Apply Field Merge**.

## Environment Variables

See `.env.example` for `DATABASE_URL`, `USE_POSTGRES`, `PORT`, `JWT_SECRET`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_WS_URL`, and optional external integration keys (SMTP, Stripe, Razorpay, WhatsApp, Slack).

## Production Build & Deployment

```bash
npm run build        # Compiles TypeScript API + Next.js production bundle
npm run start:server # Runs node server/dist/index.js
npm run start:web    # Runs next start -p 3000
```

Deploy `server/` as a persistent Node.js container (required for WebSockets) with managed PostgreSQL (RDS / Cloud SQL / Neon), and deploy `web/` to Vercel, Netlify, or a Docker container behind HTTPS (required for Service Worker installation in production browsers).
