// Shared multi-tenant types for Nexora ERP & CRM (Server + Web + IndexedDB)

export type Role =
  | "ADMIN"
  | "SALES"
  | "FINANCE"
  | "WAREHOUSE"
  | "SUPPORT"
  | "HR"
  | "READ_ONLY";

export type ModuleKey =
  | "dashboard"
  | "contacts"
  | "pipeline"
  | "quotes"
  | "support"
  | "marketing"
  | "finance"
  | "inventory"
  | "procurement"
  | "operations"
  | "hr"
  | "audit"
  | "users"
  | "integrations";

export type PermissionAction = "read" | "create" | "update" | "delete" | "approve" | "export";

export type EntityType =
  | "contacts"
  | "companies"
  | "leads"
  | "opportunities"
  | "quotes"
  | "tickets"
  | "kbArticles"
  | "campaigns"
  | "segments"
  | "templates"
  | "automationRules"
  | "accounts"
  | "journalEntries"
  | "invoices"
  | "payments"
  | "bankTransactions"
  | "warehouses"
  | "products"
  | "stockLevels"
  | "stockMovements"
  | "cycleCounts"
  | "vendors"
  | "requisitions"
  | "rfqs"
  | "purchaseOrders"
  | "goodsReceipts"
  | "salesOrders"
  | "workOrders"
  | "boms"
  | "tasks"
  | "timeLogs"
  | "employees"
  | "leaveRequests"
  | "shifts"
  | "expenseClaims"
  | "payrollRuns"
  | "notifications"
  | "webhooks"
  | "webhookDeliveries";

export interface BaseEntity {
  id: string;
  organizationId: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  updatedBy?: string;
  version: number;
  deletedAt?: string | null;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  currency: string;
  taxRegion: string;
  gstNumber?: string;
  plan: "ENTERPRISE" | "GROWTH" | "STARTER";
  createdAt: string;
}

export interface User {
  id: string;
  organizationId: string;
  email: string;
  name: string;
  role: Role;
  department: string;
  title: string;
  avatarColor: string;
  mfaEnabled: boolean;
  mfaSecret?: string;
  passwordHash: string;
  active: boolean;
  lastLoginAt?: string;
  createdAt: string;
}

export type PublicUser = Omit<User, "passwordHash" | "mfaSecret">;

export interface InteractionItem {
  id: string;
  type: "CALL" | "EMAIL" | "MEETING" | "NOTE" | "QUOTE" | "TICKET";
  summary: string;
  by: string;
  at: string;
}

export interface AttachmentMeta {
  id: string;
  name: string;
  sizeKb: number;
  mimeType: string;
  uploadedAt: string;
}

export interface Company extends BaseEntity {
  name: string;
  industry: string;
  website?: string;
  city: string;
  country: string;
  annualRevenue: number;
  size: string;
  ownerId: string;
  tags: string[];
}

export interface Contact extends BaseEntity {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  title: string;
  companyId?: string;
  companyName: string;
  lifecycle: "LEAD" | "MQL" | "SQL" | "CUSTOMER" | "CHURNED";
  leadScore: number;
  source: string;
  ownerId: string;
  tags: string[];
  customFields: Record<string, string>;
  interactions: InteractionItem[];
  attachments: AttachmentMeta[];
  notes?: string;
}

export type DealStage =
  | "DISCOVERY"
  | "QUALIFIED"
  | "PROPOSAL"
  | "NEGOTIATION"
  | "CLOSED_WON"
  | "CLOSED_LOST";

export interface Opportunity extends BaseEntity {
  title: string;
  companyName: string;
  contactId?: string;
  contactName: string;
  stage: DealStage;
  value: number;
  currency: string;
  probability: number;
  expectedCloseDate: string;
  ownerId: string;
  nextFollowUp?: string;
  winLossReason?: string;
  notes?: string;
}

export interface QuoteLineItem {
  id: string;
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  discountPct: number;
  taxPct: number;
  lineTotal: number;
}

export interface Quote extends BaseEntity {
  quoteNumber: string;
  opportunityId?: string;
  contactId?: string;
  customerName: string;
  customerEmail: string;
  currency: string;
  status: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "SENT" | "ACCEPTED" | "REJECTED" | "CONVERTED";
  validUntil: string;
  items: QuoteLineItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  notes?: string;
  salesOrderId?: string;
  invoiceId?: string;
  approvedBy?: string;
}

export interface TicketComment {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  internal: boolean;
  createdAt: string;
}

export interface Ticket extends BaseEntity {
  ticketNumber: string;
  subject: string;
  description: string;
  customerName: string;
  customerEmail: string;
  contactId?: string;
  channel: "EMAIL" | "WEB" | "PHONE" | "WHATSAPP" | "CHAT";
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  status: "OPEN" | "IN_PROGRESS" | "WAITING" | "RESOLVED" | "CLOSED";
  assigneeId?: string;
  slaDueAt: string;
  slaBreached: boolean;
  tags: string[];
  comments: TicketComment[];
}

export interface KbArticle extends BaseEntity {
  title: string;
  category: string;
  summary: string;
  content: string;
  views: number;
  helpful: number;
  published: boolean;
}

export interface Campaign extends BaseEntity {
  name: string;
  channel: "EMAIL" | "SMS" | "WHATSAPP" | "SOCIAL" | "EVENT";
  status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "PAUSED";
  segmentId?: string;
  segmentName: string;
  budget: number;
  spend: number;
  sentCount: number;
  openCount: number;
  clickCount: number;
  conversions: number;
  attributedRevenue: number;
  startDate: string;
  endDate: string;
}

export interface Segment extends BaseEntity {
  name: string;
  criteria: string;
  contactCount: number;
  tags: string[];
}

export interface MessageTemplate extends BaseEntity {
  name: string;
  channel: "EMAIL" | "SMS" | "WHATSAPP";
  subject?: string;
  body: string;
  variables: string[];
}

export interface AutomationRule extends BaseEntity {
  name: string;
  trigger: string;
  condition: string;
  action: string;
  active: boolean;
  runsCount: number;
  lastRunAt?: string;
}

export interface Account extends BaseEntity {
  code: string;
  name: string;
  type: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
  currency: string;
  balance: number;
  parentCode?: string;
}

export interface JournalLine {
  accountId: string;
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
}

export interface JournalEntry extends BaseEntity {
  entryNumber: string;
  date: string;
  memo: string;
  referenceType?: string;
  referenceId?: string;
  status: "DRAFT" | "POSTED";
  currency: string;
  totalDebit: number;
  totalCredit: number;
  lines: JournalLine[];
}

export interface InvoiceLineItem {
  productId?: string;
  sku?: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxPct: number;
  lineTotal: number;
}

export interface Invoice extends BaseEntity {
  invoiceNumber: string;
  type: "AR" | "AP";
  partyName: string;
  partyEmail?: string;
  contactId?: string;
  salesOrderId?: string;
  purchaseOrderId?: string;
  currency: string;
  exchangeRate: number;
  issueDate: string;
  dueDate: string;
  status: "DRAFT" | "ISSUED" | "PARTIAL" | "PAID" | "OVERDUE" | "VOID";
  subtotal: number;
  taxTotal: number;
  gstBreakdown: { cgst: number; sgst: number; igst: number };
  total: number;
  amountPaid: number;
  balanceDue: number;
  items: InvoiceLineItem[];
  notes?: string;
}

export interface Payment extends BaseEntity {
  paymentNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  direction: "INBOUND" | "OUTBOUND";
  partyName: string;
  amount: number;
  currency: string;
  method: "BANK_TRANSFER" | "UPI" | "CARD" | "CASH" | "CHEQUE";
  reference: string;
  paidAt: string;
  reconciled: boolean;
}

export interface BankTransaction extends BaseEntity {
  date: string;
  description: string;
  reference: string;
  amount: number;
  type: "CREDIT" | "DEBIT";
  currency: string;
  matchedPaymentId?: string;
  reconciled: boolean;
}

export interface Warehouse extends BaseEntity {
  code: string;
  name: string;
  city: string;
  country: string;
  managerName: string;
  capacityUnits: number;
}

export interface Product extends BaseEntity {
  sku: string;
  barcode: string;
  name: string;
  category: string;
  unit: string;
  unitCost: number;
  unitPrice: number;
  taxPct: number;
  reorderLevel: number;
  trackBatch: boolean;
  trackSerial: boolean;
  active: boolean;
}

export interface StockLevel extends BaseEntity {
  productId: string;
  sku: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  quantityOnHand: number;
  quantityReserved: number;
  quantityAvailable: number;
  batchNumber?: string;
  serialPrefix?: string;
  binLocation: string;
  reorderLevel: number;
}

export interface StockMovement extends BaseEntity {
  productId: string;
  sku: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  type: "INBOUND" | "OUTBOUND" | "TRANSFER_IN" | "TRANSFER_OUT" | "ADJUSTMENT" | "CYCLE_COUNT";
  quantity: number;
  referenceType?: string;
  referenceId?: string;
  batchNumber?: string;
  reason: string;
  performedBy: string;
}

export interface CycleCount extends BaseEntity {
  countNumber: string;
  warehouseId: string;
  warehouseName: string;
  productId: string;
  sku: string;
  productName: string;
  systemQty: number;
  countedQty: number;
  variance: number;
  status: "PENDING" | "APPROVED" | "RECONCILED";
  countedBy: string;
  countedAt: string;
  offlineCaptured: boolean;
}

export interface Vendor extends BaseEntity {
  name: string;
  code: string;
  email: string;
  phone: string;
  category: string;
  country: string;
  paymentTerms: string;
  rating: number;
  onTimeDeliveryPct: number;
  defectRatePct: number;
  totalSpend: number;
}

export interface Requisition extends BaseEntity {
  reqNumber: string;
  department: string;
  requestedBy: string;
  productId: string;
  productName: string;
  quantity: number;
  estimatedCost: number;
  neededBy: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CONVERTED";
  notes?: string;
}

export interface Rfq extends BaseEntity {
  rfqNumber: string;
  vendorId: string;
  vendorName: string;
  productName: string;
  quantity: number;
  quotedPrice?: number;
  leadTimeDays?: number;
  status: "SENT" | "RECEIVED" | "SELECTED" | "CLOSED";
}

export interface PoLineItem {
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
}

export interface PurchaseOrder extends BaseEntity {
  poNumber: string;
  vendorId: string;
  vendorName: string;
  warehouseId: string;
  warehouseName: string;
  currency: string;
  orderDate: string;
  expectedDate: string;
  status: "DRAFT" | "APPROVED" | "ISSUED" | "PARTIALLY_RECEIVED" | "RECEIVED" | "MATCHED" | "CANCELLED";
  items: PoLineItem[];
  subtotal: number;
  taxTotal: number;
  total: number;
  grnId?: string;
  invoiceId?: string;
  threeWayMatch: "PENDING" | "MATCHED" | "DISCREPANCY";
}

export interface GoodsReceipt extends BaseEntity {
  grnNumber: string;
  purchaseOrderId: string;
  poNumber: string;
  vendorName: string;
  warehouseId: string;
  warehouseName: string;
  receivedDate: string;
  receivedBy: string;
  items: { productId: string; sku: string; name: string; orderedQty: number; receivedQty: number; damagedQty: number; batchNumber?: string }[];
  status: "RECEIVED" | "INSPECTED" | "ACCEPTED";
}

export type FulfillmentStatus = "PENDING" | "PICKED" | "PACKED" | "SHIPPED" | "DELIVERED" | "CANCELLED";

export interface SalesOrder extends BaseEntity {
  orderNumber: string;
  quoteId?: string;
  opportunityId?: string;
  customerName: string;
  customerEmail: string;
  warehouseId: string;
  warehouseName: string;
  currency: string;
  orderDate: string;
  status: FulfillmentStatus;
  items: { productId: string; sku: string; name: string; quantity: number; unitPrice: number; lineTotal: number }[];
  subtotal: number;
  taxTotal: number;
  total: number;
  trackingNumber?: string;
  carrier?: string;
  invoiceId?: string;
  inventoryDeducted: boolean;
}

export interface BomItem {
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitCost: number;
}

export interface Bom extends BaseEntity {
  code: string;
  productId: string;
  productName: string;
  versionLabel: string;
  components: BomItem[];
  totalMaterialCost: number;
  laborMinutes: number;
}

export interface WorkOrder extends BaseEntity {
  woNumber: string;
  bomId: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  quantity: number;
  status: "PLANNED" | "IN_PROGRESS" | "QA_HOLD" | "COMPLETED";
  assigneeName: string;
  dueDate: string;
  progressPct: number;
}

export interface ProjectTask extends BaseEntity {
  title: string;
  projectName: string;
  milestone: string;
  assigneeId?: string;
  assigneeName: string;
  priority: "LOW" | "MEDIUM" | "HIGH";
  status: "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE";
  dueDate: string;
  estimatedHours: number;
  loggedHours: number;
}

export interface TimeLog extends BaseEntity {
  taskId: string;
  taskTitle: string;
  employeeName: string;
  date: string;
  hours: number;
  billable: boolean;
  notes?: string;
}

export interface Employee extends BaseEntity {
  employeeCode: string;
  name: string;
  email: string;
  department: string;
  title: string;
  managerId?: string;
  managerName?: string;
  location: string;
  shift: "MORNING" | "GENERAL" | "EVENING" | "NIGHT";
  baseSalary: number;
  currency: string;
  status: "ACTIVE" | "ON_LEAVE" | "INACTIVE";
  joinDate: string;
  attendancePct: number;
}

export interface LeaveRequest extends BaseEntity {
  employeeId: string;
  employeeName: string;
  department: string;
  leaveType: "ANNUAL" | "SICK" | "CASUAL" | "PARENTAL" | "UNPAID";
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  approvedBy?: string;
}

export interface ShiftSchedule extends BaseEntity {
  employeeId: string;
  employeeName: string;
  shiftName: "MORNING" | "GENERAL" | "EVENING" | "NIGHT";
  startTime: string;
  endTime: string;
  location: string;
  workDays: string;
}

export interface ExpenseClaim extends BaseEntity {
  claimNumber: string;
  employeeId: string;
  employeeName: string;
  category: "TRAVEL" | "MEALS" | "SOFTWARE" | "EQUIPMENT" | "CLIENT" | "OTHER";
  description: string;
  amount: number;
  currency: string;
  expenseDate: string;
  status: "PENDING" | "APPROVED" | "REIMBURSED" | "REJECTED";
  receiptName?: string;
}

export interface PayrollRun extends BaseEntity {
  period: string;
  payDate: string;
  employeeCount: number;
  grossTotal: number;
  deductionsTotal: number;
  netTotal: number;
  currency: string;
  status: "DRAFT" | "APPROVED" | "DISBURSED";
}

export interface NotificationItem extends BaseEntity {
  title: string;
  message: string;
  category: "MENTION" | "DEAL" | "INVENTORY" | "TICKET" | "FINANCE" | "SYNC" | "SYSTEM";
  read: boolean;
  link?: string;
  actorName?: string;
}

export interface WebhookEndpoint extends BaseEntity {
  name: string;
  url: string;
  events: string[];
  secret: string;
  active: boolean;
  lastStatus?: number;
  lastTriggeredAt?: string;
}

export interface WebhookDelivery extends BaseEntity {
  webhookId: string;
  webhookName: string;
  event: string;
  payload: Record<string, unknown>;
  status: "DELIVERED" | "RETRYING" | "FAILED";
  attempts: number;
  httpStatus?: number;
  nextRetryAt?: string;
  lastError?: string;
}

export interface AuditLog {
  id: string;
  organizationId: string;
  actorId: string;
  actorName: string;
  actorRole: Role;
  action: "CREATE" | "UPDATE" | "DELETE" | "APPROVE" | "CONVERT" | "SYNC" | "CONFLICT_RESOLVED" | "LOGIN";
  entityType: string;
  entityId: string;
  summary: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  offlineTimestamp?: string | null;
  serverSyncTimestamp: string;
  source: "ONLINE" | "OFFLINE_SYNC" | "SYSTEM";
}

export interface SyncMutation {
  mutationId: string;
  entityType: EntityType;
  entityId: string;
  operation: "CREATE" | "UPDATE" | "DELETE";
  payload: Record<string, unknown>;
  baseVersion: number;
  clientTimestamp: string;
  userId: string;
  userName: string;
  organizationId: string;
  changedFields: string[];
  retryCount: number;
  status: "PENDING" | "SYNCING" | "CONFLICT" | "FAILED" | "SYNCED";
  lastError?: string;
}

export interface ConflictRecord {
  id: string;
  organizationId: string;
  entityType: EntityType;
  entityId: string;
  recordLabel: string;
  critical: boolean;
  clientVersion: number;
  serverVersion: number;
  clientData: Record<string, unknown>;
  serverData: Record<string, unknown>;
  conflictingFields: string[];
  detectedAt: string;
  resolved: boolean;
  resolution?: "KEEP_CLIENT" | "KEEP_SERVER" | "MERGE";
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface WsEvent {
  type:
    | "ENTITY_CHANGED"
    | "NOTIFICATION"
    | "CONFLICT_DETECTED"
    | "SYNC_ACK"
    | "PRESENCE"
    | "HEARTBEAT_ACK";
  organizationId: string;
  entityType?: EntityType;
  entityId?: string;
  operation?: "CREATE" | "UPDATE" | "DELETE";
  data?: Record<string, unknown>;
  notification?: NotificationItem;
  actorName?: string;
  timestamp: string;
}

export const CRITICAL_CONFLICT_ENTITIES: EntityType[] = [
  "invoices",
  "stockLevels",
  "cycleCounts",
  "opportunities",
  "salesOrders",
  "purchaseOrders",
];
