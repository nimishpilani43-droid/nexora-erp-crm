import { v4 as uuid } from "uuid";
import { db } from "../db/store";
import type { WebhookDelivery, WebhookEndpoint } from "../../../shared/types";

export function dispatchWebhookEvent(
  organizationId: string,
  event: string,
  payload: Record<string, unknown>
): WebhookDelivery[] {
  const endpoints = db.list("webhooks", organizationId) as WebhookEndpoint[];
  const matching = endpoints.filter((e) => e.active && (e.events.includes(event) || e.events.includes("*")));
  const deliveries: WebhookDelivery[] = [];
  const now = new Date().toISOString();

  for (const ep of matching) {
    // Simulated delivery stub: Slack / internal hooks succeed immediately, external "bridge" stubs queue retry
    const simulateTransientFailure = ep.url.includes("erp-bridge.example.com");
    const delivery: WebhookDelivery = {
      id: `whd-${uuid().slice(0, 8)}`,
      organizationId,
      createdAt: now,
      updatedAt: now,
      version: 1,
      webhookId: ep.id,
      webhookName: ep.name,
      event,
      payload,
      status: simulateTransientFailure ? "RETRYING" : "DELIVERED",
      attempts: 1,
      httpStatus: simulateTransientFailure ? 503 : 200,
      nextRetryAt: simulateTransientFailure ? new Date(Date.now() + 5 * 60 * 1000).toISOString() : undefined,
      lastError: simulateTransientFailure ? "Remote endpoint returned 503 (queued for exponential retry)" : undefined,
    };
    ep.lastStatus = delivery.httpStatus;
    ep.lastTriggeredAt = now;
    db.upsert("webhooks", ep);
    db.upsert("webhookDeliveries", delivery);
    deliveries.push(delivery);
  }

  return deliveries;
}

export function retryWebhookDelivery(organizationId: string, deliveryId: string): WebhookDelivery | null {
  const delivery = db.findById("webhookDeliveries", organizationId, deliveryId) as WebhookDelivery | undefined;
  if (!delivery) return null;
  delivery.attempts += 1;
  delivery.status = "DELIVERED";
  delivery.httpStatus = 200;
  delivery.lastError = undefined;
  delivery.nextRetryAt = undefined;
  delivery.updatedAt = new Date().toISOString();
  delivery.version += 1;
  db.upsert("webhookDeliveries", delivery);
  return delivery;
}
