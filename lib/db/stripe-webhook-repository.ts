import "server-only";

import { CartStatus, DesignStatus, OrderSource, OrderStatus, PaymentStatus, Prisma } from "@prisma/client";
import { z } from "zod";

import { getServerEnv } from "@/lib/config/env";
import { withPrisma } from "@/lib/db/client";
import { createProductionJobsForPaidOrder } from "@/lib/db/production-repository";
import { isSupportedCheckoutEvent, reduceCheckoutState } from "@/lib/domain/commerce/payment";
import type { StripeWebhookMessage } from "@/lib/integrations/payments/stripe";

const referencesSchema = z.object({
  commerceSource: z.literal("DIRECT"),
  tenantId: z.string().uuid(),
  cartId: z.string().uuid(),
  orderId: z.string().uuid(),
  paymentId: z.string().uuid(),
}).strict();
const CHECKOUT_PENDING = "CHECKOUT_PENDING" as const;

function safePayload(message: StripeWebhookMessage) {
  return {
    schemaVersion: 1,
    livemode: message.livemode,
    providerCreatedAt: message.createdAt.toISOString(),
    session: message.session ? {
      id: message.session.id,
      status: message.session.status,
      paymentStatus: message.session.paymentStatus,
      paymentIntentId: message.session.paymentIntentId,
      amountTotal: message.session.amountTotal,
      currency: message.session.currency,
      references: {
        commerceSource: message.session.metadata.commerceSource ?? null,
        tenantId: message.session.metadata.tenantId ?? null,
        cartId: message.session.metadata.cartId ?? null,
        orderId: message.session.metadata.orderId ?? null,
        paymentId: message.session.metadata.paymentId ?? null,
      },
    } : null,
  };
}

function safeCustomerAddress(address: NonNullable<NonNullable<StripeWebhookMessage["session"]>["customer"]["address"]>) {
  return {
    line1: address.line1,
    line2: address.line2,
    city: address.city,
    state: address.state,
    postalCode: address.postal_code,
    country: address.country,
  };
}

async function markIgnored(
  transaction: Prisma.TransactionClient,
  webhookId: string,
  code: string,
  tenantId?: string,
) {
  await transaction.webhookEvent.update({
    where: { id: webhookId },
    data: { tenantId, failedAt: new Date(), error: code },
  });
  return { disposition: "ignored" as const, code };
}

export async function reduceStripeWebhook(message: StripeWebhookMessage) {
  return withPrisma(async (prisma) => {
    try {
      return await prisma.$transaction(async (transaction) => {
        const webhook = await transaction.webhookEvent.create({
          data: {
            provider: "stripe",
            externalId: message.externalId,
            eventType: message.eventType,
            payload: safePayload(message) as Prisma.InputJsonValue,
          },
        });

        if (!isSupportedCheckoutEvent(message.eventType) || !message.session) {
          await transaction.webhookEvent.update({ where: { id: webhook.id }, data: { processedAt: new Date() } });
          return { disposition: "ignored" as const, code: "UNSUPPORTED_EVENT" };
        }
        const expectedLiveMode = getServerEnv().STRIPE_MODE === "live";
        if (message.livemode !== expectedLiveMode) {
          return markIgnored(transaction, webhook.id, "STRIPE_MODE_MISMATCH");
        }
        const references = referencesSchema.safeParse({
          commerceSource: message.session.metadata.commerceSource,
          tenantId: message.session.metadata.tenantId,
          cartId: message.session.metadata.cartId,
          orderId: message.session.metadata.orderId,
          paymentId: message.session.metadata.paymentId,
        });
        if (!references.success) return markIgnored(transaction, webhook.id, "INVALID_CHECKOUT_REFERENCES");

        const payment = await transaction.payment.findFirst({
          where: {
            id: references.data.paymentId,
            tenantId: references.data.tenantId,
            orderId: references.data.orderId,
            order: { source: OrderSource.DIRECT },
          },
          include: {
            order: {
              include: {
                items: { include: { productVariant: { include: { product: true } } } },
                cart: true,
              },
            },
          },
        });
        if (!payment || payment.order.cartId !== references.data.cartId) {
          return markIgnored(transaction, webhook.id, "PAYMENT_REFERENCE_MISMATCH", references.data.tenantId);
        }
        if (payment.providerSessionId && payment.providerSessionId !== message.session.id) {
          return markIgnored(transaction, webhook.id, "CHECKOUT_SESSION_MISMATCH", references.data.tenantId);
        }
        if (
          message.session.amountTotal !== payment.amountCents
          || message.session.currency?.toUpperCase() !== payment.currency.toUpperCase()
        ) {
          return markIgnored(transaction, webhook.id, "PAYMENT_AMOUNT_MISMATCH", references.data.tenantId);
        }

        const currentOrderState = payment.order.status === OrderStatus.PENDING_PAYMENT
          ? "PENDING_PAYMENT"
          : payment.order.status === OrderStatus.CANCELLED
            ? "CANCELLED"
            : "PAID";
        const currentCartState = payment.order.cart?.status === CartStatus.ACTIVE
          ? "ACTIVE"
          : payment.order.cart?.status === CHECKOUT_PENDING
            ? "CHECKOUT_PENDING"
            : "CONVERTED";
        const next = reduceCheckoutState({
          paymentStatus: payment.status,
          orderStatus: currentOrderState,
          cartStatus: currentCartState,
        }, message.eventType, message.session.paymentStatus);
        const now = new Date();
        const providerPayload = {
          checkoutStatus: message.session.status,
          paymentStatus: message.session.paymentStatus,
          lastEventType: message.eventType,
          lastEventId: message.externalId,
        };

        if (next.paymentStatus === "SUCCEEDED") {
          await transaction.payment.update({
            where: { id: payment.id },
            data: {
              providerSessionId: message.session.id,
              providerPaymentId: message.session.paymentIntentId,
              status: PaymentStatus.SUCCEEDED,
              failureCode: null,
              failureMessage: null,
              providerPayload,
              version: { increment: 1 },
            },
          });
          await transaction.order.update({
            where: { id: payment.orderId },
            data: {
              status: payment.order.status === OrderStatus.PENDING_PAYMENT || payment.order.status === OrderStatus.CANCELLED
                ? OrderStatus.PAID
                : payment.order.status,
              paymentStatus: PaymentStatus.SUCCEEDED,
              placedAt: payment.order.placedAt ?? now,
              cancelledAt: null,
              customerEmail: message.session.customer.email ?? payment.order.customerEmail,
              customerName: message.session.customer.name ?? payment.order.customerName,
              customerPhone: message.session.customer.phone ?? payment.order.customerPhone,
              shippingAddress: message.session.customer.address
                ? safeCustomerAddress(message.session.customer.address)
                : payment.order.shippingAddress ?? undefined,
              version: { increment: 1 },
            },
          });
          if (payment.order.cartId) {
            await transaction.cart.updateMany({
              where: { id: payment.order.cartId, status: { not: CartStatus.CONVERTED } },
              data: {
                status: CartStatus.CONVERTED,
                sessionTokenHash: null,
                checkoutStartedAt: null,
                version: { increment: 1 },
              },
            });
          }
          await transaction.designProject.updateMany({
            where: {
              id: { in: payment.order.items.flatMap((item) => item.designProjectId ? [item.designProjectId] : []) },
              tenantId: payment.tenantId,
              status: DesignStatus.APPROVED,
            },
            data: { status: DesignStatus.ORDERED, version: { increment: 1 } },
          });
          await createProductionJobsForPaidOrder(transaction, {
            tenantId: payment.tenantId,
            orderId: payment.orderId,
            orderItems: payment.order.items,
            eventId: message.externalId,
          });
          await transaction.auditLog.create({
            data: {
              tenantId: payment.tenantId,
              actorUserId: payment.order.customerUserId,
              action: "PAYMENT_SUCCEEDED",
              entityType: "Order",
              entityId: payment.orderId,
              metadata: { paymentId: payment.id, eventId: message.externalId },
            },
          });
        } else if (next.paymentStatus === "FAILED") {
          const failedPayment = await transaction.payment.updateMany({
            where: { id: payment.id, status: { not: PaymentStatus.SUCCEEDED } },
            data: {
              providerSessionId: message.session.id,
              providerPaymentId: message.session.paymentIntentId,
              status: PaymentStatus.FAILED,
              failureCode: message.eventType === "checkout.session.expired" ? "session_expired" : "payment_failed",
              providerPayload,
              version: { increment: 1 },
            },
          });
          if (failedPayment.count > 0) {
            await transaction.order.updateMany({
              where: { id: payment.orderId, paymentStatus: { not: PaymentStatus.SUCCEEDED } },
              data: {
                status: OrderStatus.CANCELLED,
                paymentStatus: PaymentStatus.FAILED,
                cancelledAt: now,
                version: { increment: 1 },
              },
            });
            if (payment.order.cartId) {
              await transaction.cart.updateMany({
                where: { id: payment.order.cartId, status: CHECKOUT_PENDING },
                data: { status: CartStatus.ACTIVE, checkoutStartedAt: null, version: { increment: 1 } },
              });
            }
          }
        } else {
          await transaction.payment.update({
            where: { id: payment.id },
            data: {
              providerSessionId: message.session.id,
              providerPaymentId: message.session.paymentIntentId,
              status: PaymentStatus.PENDING,
              providerPayload,
              version: { increment: 1 },
            },
          });
        }

        await transaction.webhookEvent.update({
          where: { id: webhook.id },
          data: { tenantId: payment.tenantId, processedAt: now },
        });
        return { disposition: "processed" as const, code: next.paymentStatus };
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const existing = await prisma.webhookEvent.findUnique({
          where: { provider_externalId: { provider: "stripe", externalId: message.externalId } },
        });
        if (existing) {
          return { disposition: "duplicate" as const, code: existing.error ?? "ALREADY_RECEIVED" };
        }
      }
      throw error;
    }
  });
}
