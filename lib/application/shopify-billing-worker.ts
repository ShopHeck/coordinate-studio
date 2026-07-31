import "server-only";

import { synchronizeVerifiedShopifySubscription } from "@/lib/application/shopify-billing";
import {
  completeShopifyUsageEvent,
  failShopifyUsageEvent,
  leaseNextShopifyUsageEvent,
  listShopifySubscriptionsDueForSync,
  type LeasedShopifyUsageEvent,
} from "@/lib/db/shopify-billing-repository";
import {
  shopifyAppEventsProvider,
  ShopifyAppEventsProviderError,
  type ShopifyAppEventsProvider,
} from "@/lib/integrations/billing/shopify-app-events";
import {
  shopifyAppPricingProvider,
  type ShopifyAppPricingProvider,
} from "@/lib/integrations/billing/shopify-app-pricing";
import { sendOperationsAlert } from "@/lib/integrations/operations/alert-webhook";

function safeBillingWorkerError(error: unknown) {
  if (error instanceof ShopifyAppEventsProviderError) return error.code;
  if (error instanceof Error && /^[A-Z][A-Z0-9_]{2,80}$/.test(error.message)) {
    return error.message;
  }
  return "SHOPIFY_BILLING_WORKER_FAILED";
}

export async function deliverLeasedShopifyUsageEvent(
  event: LeasedShopifyUsageEvent,
  provider: ShopifyAppEventsProvider,
) {
  return provider.deliverBillingEvent({
    shopId: event.externalShopId,
    eventHandle: event.meterHandle,
    occurredAt: event.occurredAt,
    internalIdempotencyKey: event.idempotencyKey,
    quantity: event.quantity.toString(),
  });
}

export async function attemptImmediateShopifyUsageDelivery(productionFileId: string) {
  if (!shopifyAppEventsProvider.configured()) return { disposition: "not_configured" as const };
  const event = await leaseNextShopifyUsageEvent({ productionFileId });
  if (!event) return { disposition: "not_pending" as const };
  try {
    const accepted = await deliverLeasedShopifyUsageEvent(event, shopifyAppEventsProvider);
    await completeShopifyUsageEvent({ event, acceptedReference: accepted.acceptedReference });
    return { disposition: "delivered" as const };
  } catch (error) {
    const code = safeBillingWorkerError(error);
    const failed = await failShopifyUsageEvent({ event, errorCode: code });
    console.error("shopify_billing_worker.immediate_usage_failed", {
      eventId: event.id,
      errorCode: code,
    });
    return {
      disposition: failed.deadLetter ? "dead_lettered" as const : "retry_scheduled" as const,
    };
  }
}

export async function runShopifyBillingWorkerBatch(input?: {
  maxUsageEvents?: number;
  maxSubscriptionSyncs?: number;
  deadlineMs?: number;
  appEventsProvider?: ShopifyAppEventsProvider;
  appPricingProvider?: ShopifyAppPricingProvider;
}) {
  const startedAt = Date.now();
  const deadlineMs = input?.deadlineMs ?? 45_000;
  const eventsProvider = input?.appEventsProvider ?? shopifyAppEventsProvider;
  const pricingProvider = input?.appPricingProvider ?? shopifyAppPricingProvider;
  let usageDelivered = 0;
  let usageFailed = 0;
  let usageDeadLettered = 0;
  let subscriptionsSynchronized = 0;
  let subscriptionSyncFailed = 0;

  if (eventsProvider.configured()) {
    for (
      let index = 0;
      index < (input?.maxUsageEvents ?? 20) && Date.now() - startedAt < deadlineMs;
      index += 1
    ) {
      const event = await leaseNextShopifyUsageEvent();
      if (!event) break;
      try {
        const accepted = await deliverLeasedShopifyUsageEvent(event, eventsProvider);
        await completeShopifyUsageEvent({
          event,
          acceptedReference: accepted.acceptedReference,
        });
        usageDelivered += 1;
      } catch (error) {
        const code = safeBillingWorkerError(error);
        const result = await failShopifyUsageEvent({ event, errorCode: code });
        usageFailed += 1;
        if (result.deadLetter) usageDeadLettered += 1;
        console.error("shopify_billing_worker.usage_failed", {
          eventId: event.id,
          errorCode: code,
        });
      }
    }
  }

  if (pricingProvider.configured() && Date.now() - startedAt < deadlineMs) {
    const targets = await listShopifySubscriptionsDueForSync({
      limit: input?.maxSubscriptionSyncs ?? 10,
    });
    for (const target of targets) {
      if (Date.now() - startedAt >= deadlineMs) break;
      try {
        await synchronizeVerifiedShopifySubscription({
          tenantId: target.tenantId,
          shopDomain: target.shopDomain,
          provider: pricingProvider,
        });
        subscriptionsSynchronized += 1;
      } catch (error) {
        subscriptionSyncFailed += 1;
        console.error("shopify_billing_worker.subscription_sync_failed", {
          connectionId: target.id,
          errorCode: safeBillingWorkerError(error),
        });
      }
    }
  }

  const result = {
    appEventsConfigured: eventsProvider.configured(),
    appPricingConfigured: pricingProvider.configured(),
    usageProcessed: usageDelivered + usageFailed,
    usageDelivered,
    usageFailed,
    usageDeadLettered,
    subscriptionsProcessed: subscriptionsSynchronized + subscriptionSyncFailed,
    subscriptionsSynchronized,
    subscriptionSyncFailed,
  };
  if (usageFailed > 0 || subscriptionSyncFailed > 0) {
    const alert = await sendOperationsAlert({
      severity: usageDeadLettered > 0 ? "critical" : "warning",
      code: "SHOPIFY_BILLING_WORKER_ATTENTION",
      metrics: { usageFailed, usageDeadLettered, subscriptionSyncFailed },
    });
    if (alert.configured && !alert.delivered) {
      console.error("shopify_billing_worker.alert_delivery_failed", {
        errorCode: "OPERATIONS_ALERT_DELIVERY_FAILED",
      });
    }
  }
  return result;
}
