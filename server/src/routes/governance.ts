import { Router } from "express";
import { requireAuth, requirePermission } from "../auth";
import { db } from "../db/store";
import { dispatchWebhookEvent, retryWebhookDelivery } from "../services/webhookService";
import { pushNotification } from "../services/auditService";

const router = Router();

router.get("/audit", requireAuth, (req, res) => {
  const limit = Math.min(200, Number(req.query.limit) || 100);
  const items = db.raw.auditLogs
    .filter((a) => a.organizationId === req.auth!.organizationId)
    .slice(0, limit);
  res.json({ items });
});

router.post("/notifications/mention", requireAuth, (req, res) => {
  const { message, link } = req.body as { message: string; link?: string };
  if (!message) {
    res.status(400).json({ error: "Message is required" });
    return;
  }
  const ntf = pushNotification({
    organizationId: req.auth!.organizationId,
    title: `${req.auth!.name} mentioned you`,
    message,
    category: "MENTION",
    link,
    actorName: req.auth!.name,
  });
  res.status(201).json(ntf);
});

router.post("/webhooks/test", requireAuth, requirePermission("integrations", "create"), (req, res) => {
  const event = req.body?.event || "sales_order.created";
  const deliveries = dispatchWebhookEvent(req.auth!.organizationId, event, {
    test: true,
    triggeredBy: req.auth!.name,
    timestamp: new Date().toISOString(),
  });
  res.json({ deliveries });
});

router.post("/webhooks/deliveries/:id/retry", requireAuth, requirePermission("integrations", "update"), (req, res) => {
  const delivery = retryWebhookDelivery(req.auth!.organizationId, String(req.params.id));
  if (!delivery) {
    res.status(404).json({ error: "Delivery not found" });
    return;
  }
  res.json({ delivery });
});

router.get("/integrations/status", requireAuth, (_req, res) => {
  res.json({
    adapters: [
      { key: "smtp", name: "SMTP / IMAP Email Sync", status: process.env.SMTP_HOST ? "CONFIGURED" : "STUB_READY", mode: "Two-way thread capture" },
      { key: "payments", name: "Stripe / Razorpay Gateways", status: process.env.STRIPE_SECRET_KEY ? "CONFIGURED" : "STUB_READY", mode: "Payment links & auto-recon" },
      { key: "shipping", name: "Shiprocket / FedEx / BlueDart", status: "STUB_READY", mode: "AWB labels & live tracking" },
      { key: "messaging", name: "WhatsApp Business & Slack", status: process.env.SLACK_WEBHOOK_URL ? "CONFIGURED" : "STUB_READY", mode: "Omnichannel alerts & tickets" },
      { key: "accounting", name: "Tally / QuickBooks Export", status: "STUB_READY", mode: "GL voucher XML/CSV export" },
    ],
  });
});

export default router;
