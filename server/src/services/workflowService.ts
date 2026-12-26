import { v4 as uuid } from "uuid";
import { db } from "../db/store";
import type {
  Account,
  GoodsReceipt,
  Invoice,
  JournalEntry,
  Opportunity,
  Payment,
  PurchaseOrder,
  Quote,
  Role,
  SalesOrder,
  StockLevel,
  StockMovement,
  Warehouse,
} from "../../../shared/types";
import { logAudit, pushNotification } from "./auditService";
import { dispatchWebhookEvent } from "./webhookService";
import { hub } from "../ws/hub";

interface Actor {
  userId: string;
  name: string;
  role: Role;
}

function nextSeq(prefix: string, count: number): string {
  return `${prefix}-2026-${String(count + 101).padStart(3, "0")}`;
}

function adjustAccountBalance(organizationId: string, code: string, delta: number): Account | undefined {
  const accounts = db.list("accounts", organizationId) as Account[];
  const acc = accounts.find((a) => a.code === code);
  if (!acc) return undefined;
  acc.balance = Math.round((acc.balance + delta) * 100) / 100;
  acc.version += 1;
  acc.updatedAt = new Date().toISOString();
  db.upsert("accounts", acc);
  return acc;
}

/**
 * End-to-End Flagship Flow:
 * Quote -> ERP Sales Order -> Warehouse Inventory Deduction -> AR Invoice -> Double-Entry GL Journal
 */
export function convertQuoteToOrderAndInvoice(
  organizationId: string,
  quoteId: string,
  warehouseId: string | undefined,
  actor: Actor
) {
  const quote = db.findById("quotes", organizationId, quoteId) as Quote | undefined;
  if (!quote) throw new Error("Quote not found");
  if (quote.status === "CONVERTED" && quote.salesOrderId) {
    throw new Error("Quote has already been converted");
  }

  const warehouses = db.list("warehouses", organizationId) as Warehouse[];
  const warehouse = warehouses.find((w) => w.id === warehouseId) || warehouses[0];
  if (!warehouse) throw new Error("No warehouse configured");

  const now = new Date().toISOString();
  const soCount = db.list("salesOrders", organizationId).length;
  const invCount = db.list("invoices", organizationId).length;
  const jeCount = db.list("journalEntries", organizationId).length;

  const salesOrderId = `so-${uuid().slice(0, 8)}`;
  const invoiceId = `inv-${uuid().slice(0, 8)}`;

  const salesOrder: SalesOrder = {
    id: salesOrderId,
    organizationId,
    createdAt: now,
    updatedAt: now,
    createdBy: actor.userId,
    updatedBy: actor.userId,
    version: 1,
    orderNumber: nextSeq("SO", soCount + 800),
    quoteId: quote.id,
    opportunityId: quote.opportunityId,
    customerName: quote.customerName,
    customerEmail: quote.customerEmail,
    warehouseId: warehouse.id,
    warehouseName: warehouse.name,
    currency: quote.currency,
    orderDate: now,
    status: "PENDING",
    items: quote.items.map((i) => ({
      productId: i.productId,
      sku: i.sku,
      name: i.name,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      lineTotal: i.lineTotal,
    })),
    subtotal: quote.subtotal - quote.discountTotal,
    taxTotal: quote.taxTotal,
    total: quote.total,
    invoiceId,
    inventoryDeducted: true,
  };
  db.upsert("salesOrders", salesOrder);

  // Deduct inventory from chosen warehouse & record stock movements
  const movements: StockMovement[] = [];
  const stockLevels = db.list("stockLevels", organizationId) as StockLevel[];
  for (const item of quote.items) {
    const level =
      stockLevels.find((s) => s.productId === item.productId && s.warehouseId === warehouse.id) ||
      stockLevels.find((s) => s.productId === item.productId);
    if (level) {
      level.quantityOnHand = Math.max(0, level.quantityOnHand - item.quantity);
      level.quantityAvailable = Math.max(0, level.quantityOnHand - level.quantityReserved);
      level.version += 1;
      level.updatedAt = now;
      db.upsert("stockLevels", level);

      const mov: StockMovement = {
        id: `mov-${uuid().slice(0, 8)}`,
        organizationId,
        createdAt: now,
        updatedAt: now,
        version: 1,
        productId: item.productId,
        sku: item.sku,
        productName: item.name,
        warehouseId: level.warehouseId,
        warehouseName: level.warehouseName,
        type: "OUTBOUND",
        quantity: -item.quantity,
        referenceType: "SALES_ORDER",
        referenceId: salesOrder.orderNumber,
        reason: `Auto-deducted from ${quote.quoteNumber} conversion`,
        performedBy: actor.name,
      };
      db.upsert("stockMovements", mov);
      movements.push(mov);

      if (level.quantityAvailable <= level.reorderLevel) {
        pushNotification({
          organizationId,
          title: `Low Stock Alert: ${level.sku}`,
          message: `${level.warehouseName} dropped to ${level.quantityAvailable} available after ${salesOrder.orderNumber}.`,
          category: "INVENTORY",
          link: "/erp/inventory",
          actorName: "Inventory Engine",
        });
        dispatchWebhookEvent(organizationId, "inventory.low_stock", {
          sku: level.sku,
          warehouse: level.warehouseName,
          available: level.quantityAvailable,
        });
      }
    }
  }

  // Create AR Invoice with GST split
  const netSubtotal = Math.round((quote.subtotal - quote.discountTotal) * 100) / 100;
  const cgst = Math.round((quote.taxTotal / 2) * 100) / 100;
  const sgst = Math.round((quote.taxTotal - cgst) * 100) / 100;

  const invoice: Invoice = {
    id: invoiceId,
    organizationId,
    createdAt: now,
    updatedAt: now,
    createdBy: actor.userId,
    updatedBy: actor.userId,
    version: 1,
    invoiceNumber: nextSeq("INV", invCount + 400),
    type: "AR",
    partyName: quote.customerName,
    partyEmail: quote.customerEmail,
    contactId: quote.contactId,
    salesOrderId: salesOrder.id,
    currency: quote.currency,
    exchangeRate: 1,
    issueDate: now,
    dueDate: new Date(Date.now() + 30 * 86400000).toISOString(),
    status: "ISSUED",
    subtotal: netSubtotal,
    taxTotal: quote.taxTotal,
    gstBreakdown: { cgst, sgst, igst: 0 },
    total: quote.total,
    amountPaid: 0,
    balanceDue: quote.total,
    items: quote.items.map((i) => ({
      productId: i.productId,
      sku: i.sku,
      description: i.name,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      taxPct: i.taxPct,
      lineTotal: i.lineTotal,
    })),
    notes: `Auto-generated from Quote ${quote.quoteNumber} / Sales Order ${salesOrder.orderNumber}`,
  };
  db.upsert("invoices", invoice);

  // Double-entry General Ledger Journal Entry: Dr AR, Cr Revenue, Cr GST Output
  const je: JournalEntry = {
    id: `je-${uuid().slice(0, 8)}`,
    organizationId,
    createdAt: now,
    updatedAt: now,
    version: 1,
    entryNumber: nextSeq("JE", jeCount + 90),
    date: now,
    memo: `Invoice ${invoice.invoiceNumber} issued (${salesOrder.orderNumber})`,
    referenceType: "INVOICE",
    referenceId: invoice.id,
    status: "POSTED",
    currency: quote.currency,
    totalDebit: quote.total,
    totalCredit: quote.total,
    lines: [
      { accountId: "acc-1200", accountCode: "1200", accountName: "Accounts Receivable (AR)", debit: quote.total, credit: 0 },
      { accountId: "acc-4000", accountCode: "4000", accountName: "Product & Hardware Revenue", debit: 0, credit: netSubtotal },
      { accountId: "acc-2200", accountCode: "2200", accountName: "GST Output Tax Payable", debit: 0, credit: quote.taxTotal },
    ],
  };
  db.upsert("journalEntries", je);
  adjustAccountBalance(organizationId, "1200", quote.total);
  adjustAccountBalance(organizationId, "4000", netSubtotal);
  adjustAccountBalance(organizationId, "2200", quote.taxTotal);

  // Update Quote & linked Opportunity
  quote.status = "CONVERTED";
  quote.salesOrderId = salesOrder.id;
  quote.invoiceId = invoice.id;
  quote.version += 1;
  quote.updatedAt = now;
  db.upsert("quotes", quote);

  if (quote.opportunityId) {
    const opp = db.findById("opportunities", organizationId, quote.opportunityId) as Opportunity | undefined;
    if (opp && opp.stage !== "CLOSED_WON") {
      opp.stage = "CLOSED_WON";
      opp.probability = 100;
      opp.winLossReason = `Converted via ${quote.quoteNumber} → ${salesOrder.orderNumber}`;
      opp.version += 1;
      opp.updatedAt = now;
      db.upsert("opportunities", opp);
    }
  }

  logAudit({
    organizationId,
    actorId: actor.userId,
    actorName: actor.name,
    actorRole: actor.role,
    action: "CONVERT",
    entityType: "quotes",
    entityId: quote.id,
    summary: `Converted ${quote.quoteNumber} → ${salesOrder.orderNumber} + ${invoice.invoiceNumber} + ${je.entryNumber}`,
    after: { salesOrderId: salesOrder.id, invoiceId: invoice.id, journalEntryId: je.id },
  });

  pushNotification({
    organizationId,
    title: `Deal Converted: ${salesOrder.orderNumber}`,
    message: `${actor.name} converted ${quote.quoteNumber} into Sales Order, deducted stock, and issued ${invoice.invoiceNumber}.`,
    category: "DEAL",
    link: "/erp/operations",
    actorName: actor.name,
  });

  dispatchWebhookEvent(organizationId, "sales_order.created", {
    orderNumber: salesOrder.orderNumber,
    invoiceNumber: invoice.invoiceNumber,
    total: salesOrder.total,
  });

  hub.broadcast({
    type: "ENTITY_CHANGED",
    organizationId,
    entityType: "salesOrders",
    entityId: salesOrder.id,
    operation: "CREATE",
    data: salesOrder as unknown as Record<string, unknown>,
    actorName: actor.name,
    timestamp: now,
  });

  return { quote, salesOrder, invoice, journalEntry: je, movements };
}

export function recordInvoicePayment(
  organizationId: string,
  invoiceId: string,
  amount: number,
  method: Payment["method"],
  reference: string,
  actor: Actor
) {
  const invoice = db.findById("invoices", organizationId, invoiceId) as Invoice | undefined;
  if (!invoice) throw new Error("Invoice not found");
  if (amount <= 0 || amount > invoice.balanceDue + 0.01) {
    throw new Error(`Invalid payment amount. Balance due: ${invoice.balanceDue}`);
  }

  const now = new Date().toISOString();
  const payCount = db.list("payments", organizationId).length;
  const jeCount = db.list("journalEntries", organizationId).length;

  const payment: Payment = {
    id: `pay-${uuid().slice(0, 8)}`,
    organizationId,
    createdAt: now,
    updatedAt: now,
    version: 1,
    paymentNumber: nextSeq("PAY", payCount + 700),
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    direction: invoice.type === "AR" ? "INBOUND" : "OUTBOUND",
    partyName: invoice.partyName,
    amount,
    currency: invoice.currency,
    method,
    reference: reference || `REF-${Date.now().toString().slice(-6)}`,
    paidAt: now,
    reconciled: false,
  };
  db.upsert("payments", payment);

  invoice.amountPaid = Math.round((invoice.amountPaid + amount) * 100) / 100;
  invoice.balanceDue = Math.max(0, Math.round((invoice.total - invoice.amountPaid) * 100) / 100);
  invoice.status = invoice.balanceDue === 0 ? "PAID" : "PARTIAL";
  invoice.version += 1;
  invoice.updatedAt = now;
  db.upsert("invoices", invoice);

  // Double-entry Journal Entry
  const isAR = invoice.type === "AR";
  const je: JournalEntry = {
    id: `je-${uuid().slice(0, 8)}`,
    organizationId,
    createdAt: now,
    updatedAt: now,
    version: 1,
    entryNumber: nextSeq("JE", jeCount + 90),
    date: now,
    memo: `${isAR ? "Receipt" : "Disbursement"} ${payment.paymentNumber} against ${invoice.invoiceNumber}`,
    referenceType: "PAYMENT",
    referenceId: payment.id,
    status: "POSTED",
    currency: invoice.currency,
    totalDebit: amount,
    totalCredit: amount,
    lines: isAR
      ? [
          { accountId: "acc-1000", accountCode: "1000", accountName: "Cash & Bank (HDFC Corporate)", debit: amount, credit: 0 },
          { accountId: "acc-1200", accountCode: "1200", accountName: "Accounts Receivable (AR)", debit: 0, credit: amount },
        ]
      : [
          { accountId: "acc-2000", accountCode: "2000", accountName: "Accounts Payable (AP)", debit: amount, credit: 0 },
          { accountId: "acc-1000", accountCode: "1000", accountName: "Cash & Bank (HDFC Corporate)", debit: 0, credit: amount },
        ],
  };
  db.upsert("journalEntries", je);

  if (isAR) {
    adjustAccountBalance(organizationId, "1000", amount);
    adjustAccountBalance(organizationId, "1200", -amount);
  } else {
    adjustAccountBalance(organizationId, "2000", -amount);
    adjustAccountBalance(organizationId, "1000", -amount);
  }

  logAudit({
    organizationId,
    actorId: actor.userId,
    actorName: actor.name,
    actorRole: actor.role,
    action: "CREATE",
    entityType: "payments",
    entityId: payment.id,
    summary: `Recorded ${payment.paymentNumber} (${amount}) for ${invoice.invoiceNumber} → ${je.entryNumber}`,
    after: { paymentNumber: payment.paymentNumber, invoiceStatus: invoice.status, amount },
  });

  dispatchWebhookEvent(organizationId, "payment.recorded", {
    paymentNumber: payment.paymentNumber,
    invoiceNumber: invoice.invoiceNumber,
    amount,
  });

  return { payment, invoice, journalEntry: je };
}

export function transferStock(
  organizationId: string,
  input: { productId: string; fromWarehouseId: string; toWarehouseId: string; quantity: number; reason: string },
  actor: Actor
) {
  const stockLevels = db.list("stockLevels", organizationId) as StockLevel[];
  const source = stockLevels.find((s) => s.productId === input.productId && s.warehouseId === input.fromWarehouseId);
  if (!source) throw new Error("Source stock record not found");
  if (input.quantity <= 0 || source.quantityAvailable < input.quantity) {
    throw new Error(`Insufficient available stock (${source.quantityAvailable})`);
  }
  const warehouses = db.list("warehouses", organizationId) as Warehouse[];
  const targetWh = warehouses.find((w) => w.id === input.toWarehouseId);
  if (!targetWh) throw new Error("Target warehouse not found");

  const now = new Date().toISOString();
  source.quantityOnHand -= input.quantity;
  source.quantityAvailable = source.quantityOnHand - source.quantityReserved;
  source.version += 1;
  source.updatedAt = now;
  db.upsert("stockLevels", source);

  let target = stockLevels.find((s) => s.productId === input.productId && s.warehouseId === input.toWarehouseId);
  if (!target) {
    target = {
      id: `stk-${uuid().slice(0, 8)}`,
      organizationId,
      createdAt: now,
      updatedAt: now,
      version: 1,
      productId: source.productId,
      sku: source.sku,
      productName: source.productName,
      warehouseId: targetWh.id,
      warehouseName: targetWh.name,
      quantityOnHand: 0,
      quantityReserved: 0,
      quantityAvailable: 0,
      binLocation: "RECV-01",
      reorderLevel: source.reorderLevel,
    };
  }
  target.quantityOnHand += input.quantity;
  target.quantityAvailable = target.quantityOnHand - target.quantityReserved;
  target.version += 1;
  target.updatedAt = now;
  db.upsert("stockLevels", target);

  const movOut: StockMovement = {
    id: `mov-${uuid().slice(0, 8)}`,
    organizationId,
    createdAt: now,
    updatedAt: now,
    version: 1,
    productId: source.productId,
    sku: source.sku,
    productName: source.productName,
    warehouseId: source.warehouseId,
    warehouseName: source.warehouseName,
    type: "TRANSFER_OUT",
    quantity: -input.quantity,
    reason: input.reason || `Transfer to ${targetWh.name}`,
    performedBy: actor.name,
  };
  const movIn: StockMovement = {
    ...movOut,
    id: `mov-${uuid().slice(0, 8)}`,
    warehouseId: targetWh.id,
    warehouseName: targetWh.name,
    type: "TRANSFER_IN",
    quantity: input.quantity,
    reason: input.reason || `Transfer from ${source.warehouseName}`,
  };
  db.upsert("stockMovements", movOut);
  db.upsert("stockMovements", movIn);

  logAudit({
    organizationId,
    actorId: actor.userId,
    actorName: actor.name,
    actorRole: actor.role,
    action: "UPDATE",
    entityType: "stockLevels",
    entityId: source.id,
    summary: `Transferred ${input.quantity} × ${source.sku} from ${source.warehouseName} to ${targetWh.name}`,
  });

  return { source, target, movements: [movOut, movIn] };
}

export function receivePurchaseOrderAndMatch(
  organizationId: string,
  poId: string,
  actor: Actor
) {
  const po = db.findById("purchaseOrders", organizationId, poId) as PurchaseOrder | undefined;
  if (!po) throw new Error("Purchase Order not found");

  const now = new Date().toISOString();
  const grnCount = db.list("goodsReceipts", organizationId).length;
  const invCount = db.list("invoices", organizationId).length;

  const grn: GoodsReceipt = {
    id: `grn-${uuid().slice(0, 8)}`,
    organizationId,
    createdAt: now,
    updatedAt: now,
    version: 1,
    grnNumber: nextSeq("GRN", grnCount + 300),
    purchaseOrderId: po.id,
    poNumber: po.poNumber,
    vendorName: po.vendorName,
    warehouseId: po.warehouseId,
    warehouseName: po.warehouseName,
    receivedDate: now,
    receivedBy: actor.name,
    items: po.items.map((i) => ({
      productId: i.productId,
      sku: i.sku,
      name: i.name,
      orderedQty: i.quantity,
      receivedQty: i.quantity,
      damagedQty: 0,
      batchNumber: `BT-${new Date().getFullYear()}-${Math.floor(Math.random() * 900 + 100)}`,
    })),
    status: "ACCEPTED",
  };
  db.upsert("goodsReceipts", grn);

  // Add received stock
  const stockLevels = db.list("stockLevels", organizationId) as StockLevel[];
  for (const item of grn.items) {
    let lvl = stockLevels.find((s) => s.productId === item.productId && s.warehouseId === po.warehouseId);
    if (!lvl) {
      lvl = {
        id: `stk-${uuid().slice(0, 8)}`,
        organizationId,
        createdAt: now,
        updatedAt: now,
        version: 1,
        productId: item.productId,
        sku: item.sku,
        productName: item.name,
        warehouseId: po.warehouseId,
        warehouseName: po.warehouseName,
        quantityOnHand: 0,
        quantityReserved: 0,
        quantityAvailable: 0,
        batchNumber: item.batchNumber,
        binLocation: "RECV-01",
        reorderLevel: 20,
      };
    }
    lvl.quantityOnHand += item.receivedQty;
    lvl.quantityAvailable = lvl.quantityOnHand - lvl.quantityReserved;
    lvl.version += 1;
    lvl.updatedAt = now;
    db.upsert("stockLevels", lvl);

    db.upsert("stockMovements", {
      id: `mov-${uuid().slice(0, 8)}`,
      organizationId,
      createdAt: now,
      updatedAt: now,
      version: 1,
      productId: item.productId,
      sku: item.sku,
      productName: item.name,
      warehouseId: po.warehouseId,
      warehouseName: po.warehouseName,
      type: "INBOUND",
      quantity: item.receivedQty,
      referenceType: "GRN",
      referenceId: grn.grnNumber,
      batchNumber: item.batchNumber,
      reason: `Received against ${po.poNumber}`,
      performedBy: actor.name,
    } as StockMovement);
  }

  // Create AP Bill & complete 3-way match (PO == GRN == Invoice)
  const bill: Invoice = {
    id: `inv-${uuid().slice(0, 8)}`,
    organizationId,
    createdAt: now,
    updatedAt: now,
    version: 1,
    invoiceNumber: nextSeq("BILL", invCount + 210),
    type: "AP",
    partyName: po.vendorName,
    purchaseOrderId: po.id,
    currency: po.currency,
    exchangeRate: 1,
    issueDate: now,
    dueDate: new Date(Date.now() + 30 * 86400000).toISOString(),
    status: "ISSUED",
    subtotal: po.subtotal,
    taxTotal: po.taxTotal,
    gstBreakdown: { cgst: 0, sgst: 0, igst: po.taxTotal },
    total: po.total,
    amountPaid: 0,
    balanceDue: po.total,
    items: po.items.map((i) => ({
      productId: i.productId,
      sku: i.sku,
      description: i.name,
      quantity: i.quantity,
      unitPrice: i.unitCost,
      taxPct: 18,
      lineTotal: i.lineTotal,
    })),
    notes: `Three-way matched to ${po.poNumber} and ${grn.grnNumber}`,
  };
  db.upsert("invoices", bill);

  po.grnId = grn.id;
  po.invoiceId = bill.id;
  po.status = "MATCHED";
  po.threeWayMatch = "MATCHED";
  po.version += 1;
  po.updatedAt = now;
  db.upsert("purchaseOrders", po);

  adjustAccountBalance(organizationId, "1400", po.subtotal);
  adjustAccountBalance(organizationId, "2000", po.total);

  logAudit({
    organizationId,
    actorId: actor.userId,
    actorName: actor.name,
    actorRole: actor.role,
    action: "APPROVE",
    entityType: "purchaseOrders",
    entityId: po.id,
    summary: `Received ${grn.grnNumber} & completed 3-way match for ${po.poNumber} with ${bill.invoiceNumber}`,
  });

  return { purchaseOrder: po, goodsReceipt: grn, invoice: bill };
}
