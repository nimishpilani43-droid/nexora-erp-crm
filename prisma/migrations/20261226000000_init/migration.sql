-- Nexora ERP & CRM Initial PostgreSQL Migration
-- Multi-tenant schema scoped by "organizationId" with optimistic concurrency ("version")

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE "Role" AS ENUM ('ADMIN', 'SALES', 'FINANCE', 'WAREHOUSE', 'SUPPORT', 'HR', 'READ_ONLY');
CREATE TYPE "LifecycleStage" AS ENUM ('LEAD', 'MQL', 'SQL', 'CUSTOMER', 'CHURNED');
CREATE TYPE "DealStage" AS ENUM ('DISCOVERY', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION', 'CLOSED_WON', 'CLOSED_LOST');
CREATE TYPE "QuoteStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT', 'ACCEPTED', 'REJECTED', 'CONVERTED');
CREATE TYPE "TicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'WAITING', 'RESOLVED', 'CLOSED');
CREATE TYPE "Priority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');
CREATE TYPE "InvoiceType" AS ENUM ('AR', 'AP');
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'PARTIAL', 'PAID', 'OVERDUE', 'VOID');
CREATE TYPE "AccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE');
CREATE TYPE "FulfillmentStatus" AS ENUM ('PENDING', 'PICKED', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED');
CREATE TYPE "PoStatus" AS ENUM ('DRAFT', 'APPROVED', 'ISSUED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'MATCHED', 'CANCELLED');

CREATE TABLE "Organization" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL UNIQUE,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "taxRegion" TEXT NOT NULL DEFAULT 'IN-GST',
  "gstNumber" TEXT,
  "plan" TEXT NOT NULL DEFAULT 'ENTERPRISE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "User" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "email" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "role" "Role" NOT NULL DEFAULT 'SALES',
  "department" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "avatarColor" TEXT NOT NULL DEFAULT '#4F46E5',
  "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
  "mfaSecret" TEXT,
  "passwordHash" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "lastLoginAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "User_org_role_idx" ON "User"("organizationId", "role");

CREATE TABLE "Company" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "industry" TEXT NOT NULL,
  "website" TEXT,
  "city" TEXT NOT NULL,
  "country" TEXT NOT NULL,
  "annualRevenue" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "size" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3)
);

CREATE TABLE "Contact" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "firstName" TEXT NOT NULL,
  "lastName" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "companyId" TEXT REFERENCES "Company"("id"),
  "companyName" TEXT NOT NULL,
  "lifecycle" "LifecycleStage" NOT NULL DEFAULT 'LEAD',
  "leadScore" INTEGER NOT NULL DEFAULT 0,
  "source" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "customFields" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "interactions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "attachments" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "notes" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3)
);
CREATE INDEX "Contact_org_email_idx" ON "Contact"("organizationId", "email");

CREATE TABLE "AuditLog" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "actorId" TEXT NOT NULL,
  "actorName" TEXT NOT NULL,
  "actorRole" "Role" NOT NULL,
  "action" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "before" JSONB,
  "after" JSONB,
  "offlineTimestamp" TIMESTAMP(3),
  "serverSyncTimestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "source" TEXT NOT NULL DEFAULT 'ONLINE'
);
CREATE INDEX "AuditLog_org_ts_idx" ON "AuditLog"("organizationId", "serverSyncTimestamp");

CREATE TABLE "ConflictRecord" (
  "id" TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "recordLabel" TEXT NOT NULL,
  "critical" BOOLEAN NOT NULL DEFAULT true,
  "clientVersion" INTEGER NOT NULL,
  "serverVersion" INTEGER NOT NULL,
  "clientData" JSONB NOT NULL,
  "serverData" JSONB NOT NULL,
  "conflictingFields" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolved" BOOLEAN NOT NULL DEFAULT false,
  "resolution" TEXT,
  "resolvedBy" TEXT,
  "resolvedAt" TIMESTAMP(3)
);
CREATE INDEX "ConflictRecord_org_resolved_idx" ON "ConflictRecord"("organizationId", "resolved");

-- Additional entity tables (Opportunity, Quote, Ticket, Campaign, Account,
-- JournalEntry, Invoice, Payment, Warehouse, Product, StockLevel, Vendor,
-- PurchaseOrder, SalesOrder, Employee, WebhookEndpoint) are generated via
-- `prisma migrate dev` directly from prisma/schema.prisma.
