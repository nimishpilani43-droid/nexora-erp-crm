import type {
  Account,
  AuditLog,
  AutomationRule,
  BankTransaction,
  Bom,
  Campaign,
  Company,
  ConflictRecord,
  Contact,
  CycleCount,
  Employee,
  EntityType,
  ExpenseClaim,
  GoodsReceipt,
  Invoice,
  JournalEntry,
  KbArticle,
  LeaveRequest,
  MessageTemplate,
  NotificationItem,
  Opportunity,
  Organization,
  Payment,
  PayrollRun,
  Product,
  ProjectTask,
  PurchaseOrder,
  Quote,
  Requisition,
  Rfq,
  SalesOrder,
  Segment,
  ShiftSchedule,
  StockLevel,
  StockMovement,
  Ticket,
  TimeLog,
  User,
  Vendor,
  Warehouse,
  WebhookDelivery,
  WebhookEndpoint,
  WorkOrder,
} from "../../../shared/types";

export interface DatabaseSchema {
  organizations: Organization[];
  users: User[];
  auditLogs: AuditLog[];
  conflicts: ConflictRecord[];
  processedMutations: string[];

  companies: Company[];
  contacts: Contact[];
  leads: Contact[];
  opportunities: Opportunity[];
  quotes: Quote[];
  tickets: Ticket[];
  kbArticles: KbArticle[];
  campaigns: Campaign[];
  segments: Segment[];
  templates: MessageTemplate[];
  automationRules: AutomationRule[];
  accounts: Account[];
  journalEntries: JournalEntry[];
  invoices: Invoice[];
  payments: Payment[];
  bankTransactions: BankTransaction[];
  warehouses: Warehouse[];
  products: Product[];
  stockLevels: StockLevel[];
  stockMovements: StockMovement[];
  cycleCounts: CycleCount[];
  vendors: Vendor[];
  requisitions: Requisition[];
  rfqs: Rfq[];
  purchaseOrders: PurchaseOrder[];
  goodsReceipts: GoodsReceipt[];
  salesOrders: SalesOrder[];
  workOrders: WorkOrder[];
  boms: Bom[];
  tasks: ProjectTask[];
  timeLogs: TimeLog[];
  employees: Employee[];
  leaveRequests: LeaveRequest[];
  shifts: ShiftSchedule[];
  expenseClaims: ExpenseClaim[];
  payrollRuns: PayrollRun[];
  notifications: NotificationItem[];
  webhooks: WebhookEndpoint[];
  webhookDeliveries: WebhookDelivery[];
}

export const ALL_ENTITY_TYPES: EntityType[] = [
  "companies",
  "contacts",
  "leads",
  "opportunities",
  "quotes",
  "tickets",
  "kbArticles",
  "campaigns",
  "segments",
  "templates",
  "automationRules",
  "accounts",
  "journalEntries",
  "invoices",
  "payments",
  "bankTransactions",
  "warehouses",
  "products",
  "stockLevels",
  "stockMovements",
  "cycleCounts",
  "vendors",
  "requisitions",
  "rfqs",
  "purchaseOrders",
  "goodsReceipts",
  "salesOrders",
  "workOrders",
  "boms",
  "tasks",
  "timeLogs",
  "employees",
  "leaveRequests",
  "shifts",
  "expenseClaims",
  "payrollRuns",
  "notifications",
  "webhooks",
  "webhookDeliveries",
];
