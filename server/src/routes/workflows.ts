import { Router } from "express";
import { requireAuth, requirePermission } from "../auth";
import {
  convertQuoteToOrderAndInvoice,
  receivePurchaseOrderAndMatch,
  recordInvoicePayment,
  transferStock,
} from "../services/workflowService";
import { db } from "../db/store";
import type { BankTransaction, CycleCount, Payment, StockLevel } from "../../../shared/types";
import { logAudit } from "../services/auditService";

const router = Router();

router.post("/quotes/:id/convert", requireAuth, requirePermission("quotes", "approve"), (req, res) => {
  try {
    const result = convertQuoteToOrderAndInvoice(
      req.auth!.organizationId,
      String(req.params.id),
      req.body?.warehouseId,
      { userId: req.auth!.userId, name: req.auth!.name, role: req.auth!.role }
    );
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Conversion failed" });
  }
});

router.post("/invoices/:id/pay", requireAuth, requirePermission("finance", "update"), (req, res) => {
  try {
    const { amount, method, reference } = req.body as {
      amount: number;
      method: Payment["method"];
      reference?: string;
    };
    const result = recordInvoicePayment(
      req.auth!.organizationId,
      String(req.params.id),
      Number(amount),
      method || "BANK_TRANSFER",
      reference || "",
      { userId: req.auth!.userId, name: req.auth!.name, role: req.auth!.role }
    );
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Payment failed" });
  }
});

router.post("/bank-transactions/:id/reconcile", requireAuth, requirePermission("finance", "update"), (req, res) => {
  const btx = db.findById("bankTransactions", req.auth!.organizationId, String(req.params.id)) as BankTransaction | undefined;
  if (!btx) {
    res.status(404).json({ error: "Bank transaction not found" });
    return;
  }
  btx.reconciled = true;
  if (req.body?.paymentId) btx.matchedPaymentId = req.body.paymentId;
  btx.updatedAt = new Date().toISOString();
  btx.version += 1;
  db.upsert("bankTransactions", btx);
  if (req.body?.paymentId) {
    const pay = db.findById("payments", req.auth!.organizationId, String(req.body.paymentId)) as Payment | undefined;
    if (pay) {
      pay.reconciled = true;
      db.upsert("payments", pay);
    }
  }
  res.json({ transaction: btx });
});

router.post("/inventory/transfer", requireAuth, requirePermission("inventory", "update"), (req, res) => {
  try {
    const result = transferStock(
      req.auth!.organizationId,
      req.body,
      { userId: req.auth!.userId, name: req.auth!.name, role: req.auth!.role }
    );
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Transfer failed" });
  }
});

router.post("/cycle-counts/:id/reconcile", requireAuth, requirePermission("inventory", "approve"), (req, res) => {
  const cc = db.findById("cycleCounts", req.auth!.organizationId, String(req.params.id)) as CycleCount | undefined;
  if (!cc) {
    res.status(404).json({ error: "Cycle count not found" });
    return;
  }
  const levels = db.list("stockLevels", req.auth!.organizationId) as StockLevel[];
  const lvl = levels.find((s) => s.productId === cc.productId && s.warehouseId === cc.warehouseId);
  if (lvl) {
    lvl.quantityOnHand = cc.countedQty;
    lvl.quantityAvailable = Math.max(0, cc.countedQty - lvl.quantityReserved);
    lvl.version += 1;
    lvl.updatedAt = new Date().toISOString();
    db.upsert("stockLevels", lvl);
  }
  cc.status = "RECONCILED";
  cc.version += 1;
  cc.updatedAt = new Date().toISOString();
  db.upsert("cycleCounts", cc);
  logAudit({
    organizationId: req.auth!.organizationId,
    actorId: req.auth!.userId,
    actorName: req.auth!.name,
    actorRole: req.auth!.role,
    action: "APPROVE",
    entityType: "cycleCounts",
    entityId: cc.id,
    summary: `Reconciled cycle count ${cc.countNumber} (${cc.sku} set to ${cc.countedQty})`,
  });
  res.json({ cycleCount: cc, stockLevel: lvl });
});

router.post("/purchase-orders/:id/receive", requireAuth, requirePermission("procurement", "approve"), (req, res) => {
  try {
    const result = receivePurchaseOrderAndMatch(
      req.auth!.organizationId,
      String(req.params.id),
      { userId: req.auth!.userId, name: req.auth!.name, role: req.auth!.role }
    );
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "PO receiving failed" });
  }
});

export default router;
