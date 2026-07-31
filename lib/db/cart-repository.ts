import "server-only";

import {
  CartStatus,
  DesignStatus,
  OrderSource,
  OrderStatus,
  PaymentStatus,
  ProductStatus,
  type FulfillmentMethod,
  type Prisma,
  type PrismaClient,
} from "@prisma/client";

import { getServerEnv } from "@/lib/config/env";
import { withPrisma, withPrismaRead } from "@/lib/db/client";
import { calculateCartSubtotal } from "@/lib/domain/commerce/cart";
import { approvedDesignSnapshotSchema } from "@/lib/domain/production/snapshot";
import type { CommerceActor } from "@/lib/security/commerce-access";

const CHECKOUT_PENDING = "CHECKOUT_PENDING" as const;
const cartStatuses = [CartStatus.ACTIVE, CHECKOUT_PENDING];

const cartInclude = {
  items: {
    orderBy: { createdAt: "asc" },
    include: {
      productVariant: { include: { product: true, material: true } },
      designProject: {
        select: {
          id: true,
          name: true,
          status: true,
          formattedCoordinates: true,
          approvedVersion: true,
          approvedSnapshot: true,
        },
      },
    },
  },
  orders: {
    where: { status: OrderStatus.PENDING_PAYMENT },
    orderBy: { createdAt: "desc" },
    take: 1,
    include: { payments: { orderBy: { createdAt: "desc" }, take: 1 } },
  },
} as const satisfies Prisma.CartInclude;

type CartRecord = Prisma.CartGetPayload<{ include: typeof cartInclude }>;

const preparedPaymentInclude = {
  order: { include: { items: true, cart: true } },
} as const satisfies Prisma.PaymentInclude;

type PreparedPaymentRecord = Prisma.PaymentGetPayload<{ include: typeof preparedPaymentInclude }>;

export class CartRepositoryError extends Error {
  constructor(public readonly code:
    | "CART_NOT_FOUND"
    | "CART_EMPTY"
    | "CART_VERSION_CONFLICT"
    | "CART_CHECKOUT_PENDING"
    | "CART_ITEM_NOT_FOUND"
    | "DESIGN_NOT_APPROVED"
    | "DESIGN_NOT_FOUND"
    | "PRODUCT_UNAVAILABLE"
    | "CURRENCY_MISMATCH"
    | "ORDER_ACCESS_REQUIRED"
    | "CHECKOUT_ATTEMPT_CLOSED"
    | "ORDER_NOT_FOUND"
    | "PAYMENT_ALREADY_SUCCEEDED") {
    super(code);
  }
}

export type CartDto = ReturnType<typeof serializeCart>;

function actorWhere(actor: CommerceActor): Prisma.CartWhereInput[] {
  const ownership: Prisma.CartWhereInput[] = [];
  if (actor.userId) ownership.push({ userId: actor.userId });
  if (actor.cartTokenHash) ownership.push({ sessionTokenHash: actor.cartTokenHash });
  return ownership;
}

function orderActorWhere(actor: CommerceActor): Prisma.OrderWhereInput[] {
  const ownership: Prisma.OrderWhereInput[] = [];
  if (actor.userId) ownership.push({ customerUserId: actor.userId });
  if (actor.orderTokenHash) ownership.push({ guestAccessTokenHash: actor.orderTokenHash });
  return ownership;
}

function projectActorWhere(actor: CommerceActor): Prisma.DesignProjectWhereInput[] {
  const ownership: Prisma.DesignProjectWhereInput[] = [];
  if (actor.userId) ownership.push({ ownerUserId: actor.userId });
  if (actor.guestSessionId) ownership.push({ guestSessionId: actor.guestSessionId });
  return ownership;
}

function cartExpiry() {
  const expiresAt = new Date();
  expiresAt.setUTCDate(expiresAt.getUTCDate() + getServerEnv().GUEST_SESSION_DAYS);
  return expiresAt;
}

function priceSnapshot(record: CartRecord["items"][number]) {
  return {
    schemaVersion: 1,
    productId: record.productVariant.product.id,
    productName: record.productVariant.product.name,
    productSku: record.productVariant.product.sku,
    productVariantId: record.productVariant.id,
    variantName: record.productVariant.name,
    variantSku: record.productVariant.sku,
    materialName: record.productVariant.material?.name ?? null,
    currency: record.productVariant.product.currency,
    unitPriceCents: record.productVariant.priceCents,
    pricedAt: new Date().toISOString(),
  };
}

function serializeCart(cart: CartRecord) {
  const items = cart.items.map((item) => {
    const unitPriceCents = item.productVariant.priceCents;
    const approvedSnapshot = approvedDesignSnapshotSchema.safeParse(item.designProject.approvedSnapshot);
    return {
      id: item.id,
      designProjectId: item.designProjectId,
      designName: item.designProject.name,
      designStatus: item.designProject.status,
      formattedCoordinates: item.designProject.formattedCoordinates,
      approvedVersion: item.designProject.approvedVersion,
      productName: item.productVariant.product.name,
      productSlug: item.productVariant.product.slug,
      productPreview: approvedSnapshot.success ? approvedSnapshot.data.productPreview ?? null : null,
      variantName: item.productVariant.name,
      sku: item.productVariant.sku,
      quantity: item.quantity,
      unitPriceCents,
      lineTotalCents: item.quantity * unitPriceCents,
      priceChanged: item.unitPriceCents !== unitPriceCents,
    };
  });
  const subtotalCents = calculateCartSubtotal(items);
  const pendingOrder = cart.orders[0];
  const pendingPayment = pendingOrder?.payments[0];
  return {
    id: cart.id,
    status: cart.status,
    currency: cart.currency,
    version: cart.version,
    checkoutStartedAt: cart.checkoutStartedAt?.toISOString() ?? null,
    items,
    subtotalCents,
    totalCents: subtotalCents,
    pendingCheckout: pendingOrder ? {
      orderId: pendingOrder.id,
      checkoutUrl: pendingPayment?.checkoutUrl ?? null,
      expiresAt: pendingPayment?.expiresAt?.toISOString() ?? null,
    } : null,
  };
}

async function findCurrentCart(transaction: PrismaClient, tenantId: string, actor: CommerceActor) {
  if (actor.userId) {
    const userCart = await transaction.cart.findFirst({
      where: { tenantId, userId: actor.userId, status: { in: cartStatuses } },
      orderBy: { updatedAt: "desc" },
      include: cartInclude,
    });
    if (userCart) return userCart;
  }
  if (actor.cartTokenHash) {
    return transaction.cart.findFirst({
      where: { tenantId, sessionTokenHash: actor.cartTokenHash, status: { in: cartStatuses } },
      orderBy: { updatedAt: "desc" },
      include: cartInclude,
    });
  }
  return null;
}

export async function getOwnedCart(tenantId: string, actor: CommerceActor) {
  if (actorWhere(actor).length === 0) return null;
  return withPrismaRead(async (prisma) => {
    const cart = await findCurrentCart(prisma, tenantId, actor);
    return cart ? serializeCart(cart) : null;
  });
}

async function mergeGuestCartIntoUserCart(
  transaction: Prisma.TransactionClient,
  guestCart: CartRecord,
  userCart: CartRecord,
) {
  for (const guestItem of guestCart.items) {
    const existing = userCart.items.find((item) => item.designProjectId === guestItem.designProjectId);
    await transaction.cartItem.upsert({
      where: { cartId_designProjectId: { cartId: userCart.id, designProjectId: guestItem.designProjectId } },
      update: {
        quantity: Math.min(10, (existing?.quantity ?? 0) + guestItem.quantity),
        unitPriceCents: guestItem.productVariant.priceCents,
        priceSnapshot: priceSnapshot(guestItem) as Prisma.InputJsonValue,
      },
      create: {
        cartId: userCart.id,
        productVariantId: guestItem.productVariantId,
        designProjectId: guestItem.designProjectId,
        quantity: guestItem.quantity,
        unitPriceCents: guestItem.productVariant.priceCents,
        priceSnapshot: priceSnapshot(guestItem) as Prisma.InputJsonValue,
      },
    });
  }
  await transaction.cart.update({
    where: { id: guestCart.id },
    data: { status: CartStatus.ABANDONED, sessionTokenHash: null, version: { increment: 1 } },
  });
  await transaction.cart.update({ where: { id: userCart.id }, data: { version: { increment: 1 } } });
}

export async function getOrCreateOwnedCart(tenantId: string, actor: CommerceActor) {
  if (!actor.userId && !actor.cartTokenHash) throw new CartRepositoryError("CART_NOT_FOUND");
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const userCart = actor.userId
      ? await transaction.cart.findFirst({ where: { tenantId, userId: actor.userId, status: { in: cartStatuses } }, include: cartInclude })
      : null;
    const guestCart = actor.cartTokenHash
      ? await transaction.cart.findFirst({ where: { tenantId, sessionTokenHash: actor.cartTokenHash, status: { in: cartStatuses } }, include: cartInclude })
      : null;

    if (userCart && guestCart && userCart.id !== guestCart.id) {
      if (userCart.status === CartStatus.ACTIVE && guestCart.status === CartStatus.ACTIVE) {
        await mergeGuestCartIntoUserCart(transaction, guestCart, userCart);
        return serializeCart(await transaction.cart.findUniqueOrThrow({ where: { id: userCart.id }, include: cartInclude }));
      }
      return serializeCart(userCart);
    }
    if (userCart) return serializeCart(userCart);
    if (guestCart && actor.userId && guestCart.status === CartStatus.ACTIVE) {
      const claimed = await transaction.cart.update({
        where: { id: guestCart.id },
        data: { userId: actor.userId, sessionTokenHash: null, version: { increment: 1 } },
        include: cartInclude,
      });
      return serializeCart(claimed);
    }
    if (guestCart) return serializeCart(guestCart);

    const created = await transaction.cart.create({
      data: {
        tenantId,
        userId: actor.userId,
        sessionTokenHash: actor.userId ? null : actor.cartTokenHash,
        expiresAt: actor.userId ? null : cartExpiry(),
      },
      include: cartInclude,
    });
    return serializeCart(created);
  }, { isolationLevel: "Serializable" }));
}

export async function addApprovedDesignToCart(input: {
  tenantId: string;
  cartId: string;
  designProjectId: string;
  actor: CommerceActor;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const ownership = actorWhere(input.actor);
    const projectOwnership = projectActorWhere(input.actor);
    if (ownership.length === 0 || projectOwnership.length === 0) throw new CartRepositoryError("CART_NOT_FOUND");
    const cart = await transaction.cart.findFirst({
      where: { id: input.cartId, tenantId: input.tenantId, status: CartStatus.ACTIVE, OR: ownership },
    });
    if (!cart) {
      const pending = await transaction.cart.findFirst({
        where: { id: input.cartId, tenantId: input.tenantId, status: CHECKOUT_PENDING, OR: ownership },
      });
      throw new CartRepositoryError(pending ? "CART_CHECKOUT_PENDING" : "CART_NOT_FOUND");
    }
    const project = await transaction.designProject.findFirst({
      where: {
        id: input.designProjectId,
        tenantId: input.tenantId,
        deletedAt: null,
        OR: projectOwnership,
      },
      include: { productVariant: { include: { product: true, material: true } } },
    });
    if (!project) throw new CartRepositoryError("DESIGN_NOT_FOUND");
    if (project.status !== DesignStatus.APPROVED || !project.approvedSnapshot || !project.approvedVersion) {
      throw new CartRepositoryError("DESIGN_NOT_APPROVED");
    }
    if (!project.productVariant.isActive || project.productVariant.product.status !== ProductStatus.ACTIVE) {
      throw new CartRepositoryError("PRODUCT_UNAVAILABLE");
    }
    if (project.productVariant.product.currency !== cart.currency) throw new CartRepositoryError("CURRENCY_MISMATCH");

    const snapshot = {
      schemaVersion: 1,
      productId: project.productVariant.product.id,
      productName: project.productVariant.product.name,
      productSku: project.productVariant.product.sku,
      productVariantId: project.productVariant.id,
      variantName: project.productVariant.name,
      variantSku: project.productVariant.sku,
      materialName: project.productVariant.material?.name ?? null,
      currency: project.productVariant.product.currency,
      unitPriceCents: project.productVariant.priceCents,
      pricedAt: new Date().toISOString(),
    };
    await transaction.cartItem.upsert({
      where: { cartId_designProjectId: { cartId: cart.id, designProjectId: project.id } },
      update: {
        unitPriceCents: project.productVariant.priceCents,
        priceSnapshot: snapshot,
      },
      create: {
        cartId: cart.id,
        productVariantId: project.productVariant.id,
        designProjectId: project.id,
        quantity: 1,
        unitPriceCents: project.productVariant.priceCents,
        priceSnapshot: snapshot,
      },
    });
    await transaction.cart.update({ where: { id: cart.id }, data: { version: { increment: 1 } } });
    return serializeCart(await transaction.cart.findUniqueOrThrow({ where: { id: cart.id }, include: cartInclude }));
  }, { isolationLevel: "Serializable" }));
}

export async function updateOwnedCartItem(input: {
  tenantId: string;
  itemId: string;
  quantity: number;
  expectedVersion: number;
  actor: CommerceActor;
}) {
  return mutateCartItem(input, async (transaction, item) => {
    await transaction.cartItem.update({ where: { id: item.id }, data: { quantity: input.quantity } });
  });
}

export async function removeOwnedCartItem(input: {
  tenantId: string;
  itemId: string;
  expectedVersion: number;
  actor: CommerceActor;
}) {
  return mutateCartItem(input, async (transaction, item) => {
    await transaction.cartItem.delete({ where: { id: item.id } });
  });
}

async function mutateCartItem(
  input: { tenantId: string; itemId: string; expectedVersion: number; actor: CommerceActor },
  mutation: (transaction: Prisma.TransactionClient, item: { id: string; cartId: string }) => Promise<void>,
) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const ownership = actorWhere(input.actor);
    if (ownership.length === 0) throw new CartRepositoryError("CART_NOT_FOUND");
    const item = await transaction.cartItem.findFirst({
      where: { id: input.itemId, cart: { tenantId: input.tenantId, status: CartStatus.ACTIVE, OR: ownership } },
      select: { id: true, cartId: true },
    });
    if (!item) {
      const pending = await transaction.cartItem.findFirst({
        where: { id: input.itemId, cart: { tenantId: input.tenantId, status: CHECKOUT_PENDING, OR: ownership } },
        select: { id: true },
      });
      throw new CartRepositoryError(pending ? "CART_CHECKOUT_PENDING" : "CART_ITEM_NOT_FOUND");
    }
    const changed = await transaction.cart.updateMany({
      where: { id: item.cartId, tenantId: input.tenantId, status: CartStatus.ACTIVE, version: input.expectedVersion, OR: ownership },
      data: { version: { increment: 1 } },
    });
    if (changed.count === 0) throw new CartRepositoryError("CART_VERSION_CONFLICT");
    await mutation(transaction, item);
    return serializeCart(await transaction.cart.findUniqueOrThrow({ where: { id: item.cartId }, include: cartInclude }));
  }, { isolationLevel: "Serializable" }));
}

function serializePreparedPayment(payment: PreparedPaymentRecord) {
  return {
    paymentId: payment.id,
    paymentStatus: payment.status,
    checkoutIdempotencyKey: payment.checkoutIdempotencyKey,
    providerSessionId: payment.providerSessionId,
    checkoutUrl: payment.checkoutUrl,
    expiresAt: payment.expiresAt?.toISOString() ?? null,
    order: {
      id: payment.order.id,
      number: payment.order.number,
      tenantId: payment.order.tenantId,
      cartId: payment.order.cartId,
      customerEmail: payment.order.customerEmail,
      currency: payment.order.currency,
      subtotalCents: payment.order.subtotalCents,
      totalCents: payment.order.totalCents,
      items: payment.order.items.map((item) => ({
        productName: item.productName,
        sku: item.sku,
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
      })),
    },
  };
}

export async function prepareOwnedCheckout(input: {
  tenantId: string;
  actor: CommerceActor;
  email: string;
  fulfillmentMethod: FulfillmentMethod;
  idempotencyKey: string;
  orderNumber: string;
}) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const existing = await transaction.payment.findUnique({
      where: { checkoutIdempotencyKey: input.idempotencyKey },
      include: preparedPaymentInclude,
    });
    if (existing) {
      const ownsOrder = existing.order.tenantId === input.tenantId
        && existing.order.source === OrderSource.DIRECT
        && orderActorWhere(input.actor).some((condition) =>
          "customerUserId" in condition
            ? existing.order.customerUserId === condition.customerUserId
            : existing.order.guestAccessTokenHash === condition.guestAccessTokenHash);
      if (!ownsOrder) throw new CartRepositoryError("ORDER_NOT_FOUND");
      if (existing.status === PaymentStatus.FAILED || existing.order.status === OrderStatus.CANCELLED) {
        throw new CartRepositoryError("CHECKOUT_ATTEMPT_CLOSED");
      }
      return serializePreparedPayment(existing);
    }

    const cart = await findCurrentCart(transaction as PrismaClient, input.tenantId, input.actor);
    if (!cart) throw new CartRepositoryError("CART_NOT_FOUND");
    if (cart.status === CHECKOUT_PENDING) throw new CartRepositoryError("CART_CHECKOUT_PENDING");
    if (cart.items.length === 0) throw new CartRepositoryError("CART_EMPTY");
    if (!input.actor.userId && !input.actor.orderTokenHash) throw new CartRepositoryError("ORDER_ACCESS_REQUIRED");

    for (const item of cart.items) {
      if (item.designProject.status !== DesignStatus.APPROVED || !item.designProject.approvedVersion) {
        throw new CartRepositoryError("DESIGN_NOT_APPROVED");
      }
      if (!item.productVariant.isActive || item.productVariant.product.status !== ProductStatus.ACTIVE) {
        throw new CartRepositoryError("PRODUCT_UNAVAILABLE");
      }
      if (item.productVariant.product.currency !== cart.currency) throw new CartRepositoryError("CURRENCY_MISMATCH");
    }

    const fullProjects = await transaction.designProject.findMany({
      where: { id: { in: cart.items.map((item) => item.designProjectId) }, tenantId: input.tenantId },
      select: { id: true, approvedSnapshot: true, approvedVersion: true },
    });
    const projectSnapshots = new Map(fullProjects.map((project) => [project.id, project]));
    if (projectSnapshots.size !== cart.items.length || fullProjects.some((project) => !project.approvedSnapshot)) {
      throw new CartRepositoryError("DESIGN_NOT_APPROVED");
    }

    const subtotalCents = calculateCartSubtotal(cart.items.map((item) => ({
      quantity: item.quantity,
      unitPriceCents: item.productVariant.priceCents,
    })));
    const order = await transaction.order.create({
      data: {
        tenantId: input.tenantId,
        source: OrderSource.DIRECT,
        cartId: cart.id,
        customerUserId: input.actor.userId,
        guestAccessTokenHash: input.actor.userId ? null : input.actor.orderTokenHash,
        number: input.orderNumber,
        fulfillmentMethod: input.fulfillmentMethod,
        currency: cart.currency,
        subtotalCents,
        totalCents: subtotalCents,
        customerEmail: input.email,
        items: {
          create: cart.items.map((item) => ({
            productVariantId: item.productVariantId,
            designProjectId: item.designProjectId,
            productName: item.productVariant.product.name,
            sku: item.productVariant.sku,
            quantity: item.quantity,
            unitPriceCents: item.productVariant.priceCents,
            designSnapshot: projectSnapshots.get(item.designProjectId)?.approvedSnapshot as Prisma.InputJsonValue,
          })),
        },
      },
    });
    const payment = await transaction.payment.create({
      data: {
        tenantId: input.tenantId,
        orderId: order.id,
        checkoutIdempotencyKey: input.idempotencyKey,
        amountCents: subtotalCents,
        currency: cart.currency,
      },
    });
    await transaction.cart.update({
      where: { id: cart.id },
      data: { status: CHECKOUT_PENDING, checkoutStartedAt: new Date(), version: { increment: 1 } },
    });
    return serializePreparedPayment(await transaction.payment.findUniqueOrThrow({
      where: { id: payment.id },
      include: preparedPaymentInclude,
    }));
  }, { isolationLevel: "Serializable" }));
}

export async function attachStripeCheckoutSession(input: {
  paymentId: string;
  providerSessionId: string;
  checkoutUrl: string;
  expiresAt: Date;
}) {
  return withPrisma(async (prisma) => {
    const result = await prisma.payment.updateMany({
      where: {
        id: input.paymentId,
        order: { source: OrderSource.DIRECT },
        status: { in: [PaymentStatus.PENDING, PaymentStatus.REQUIRES_ACTION] },
        OR: [{ providerSessionId: null }, { providerSessionId: input.providerSessionId }],
      },
      data: {
        providerSessionId: input.providerSessionId,
        checkoutUrl: input.checkoutUrl,
        expiresAt: input.expiresAt,
        providerPayload: { checkoutStatus: "open", expiresAt: input.expiresAt.toISOString() },
        version: { increment: 1 },
      },
    });
    if (result.count === 0) throw new CartRepositoryError("CHECKOUT_ATTEMPT_CLOSED");
  });
}

export async function failCheckoutPreparation(paymentId: string, errorCode: string) {
  return withPrisma(async (prisma) => prisma.$transaction(async (transaction) => {
    const payment = await transaction.payment.findUnique({ where: { id: paymentId }, include: { order: true } });
    if (!payment || payment.order.source !== OrderSource.DIRECT || payment.status === PaymentStatus.SUCCEEDED) return;
    await transaction.payment.update({
      where: { id: payment.id },
      data: { status: PaymentStatus.FAILED, failureCode: errorCode, version: { increment: 1 } },
    });
    await transaction.order.update({
      where: { id: payment.orderId },
      data: { status: OrderStatus.CANCELLED, paymentStatus: PaymentStatus.FAILED, cancelledAt: new Date(), version: { increment: 1 } },
    });
    if (payment.order.cartId) {
      await transaction.cart.updateMany({
        where: { id: payment.order.cartId, status: CHECKOUT_PENDING },
        data: { status: CartStatus.ACTIVE, checkoutStartedAt: null, version: { increment: 1 } },
      });
    }
  }));
}

export async function getOwnedPendingCheckout(tenantId: string, orderId: string, actor: CommerceActor) {
  const ownership = orderActorWhere(actor);
  if (ownership.length === 0) throw new CartRepositoryError("ORDER_NOT_FOUND");
  return withPrismaRead(async (prisma) => {
    const order = await prisma.order.findFirst({
      where: { id: orderId, tenantId, source: OrderSource.DIRECT, OR: ownership },
      include: { payments: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    if (!order) throw new CartRepositoryError("ORDER_NOT_FOUND");
    const payment = order.payments[0];
    if (!payment || payment.status === PaymentStatus.SUCCEEDED || order.status === OrderStatus.PAID) {
      throw new CartRepositoryError("PAYMENT_ALREADY_SUCCEEDED");
    }
    return { orderId: order.id, paymentId: payment.id, providerSessionId: payment.providerSessionId };
  });
}

export async function getOwnedOrder(tenantId: string, orderId: string, actor: CommerceActor) {
  const ownership = orderActorWhere(actor);
  if (ownership.length === 0) return null;
  return withPrismaRead(async (prisma) => {
    const order = await prisma.order.findFirst({
      where: { id: orderId, tenantId, OR: ownership },
      include: {
        items: { orderBy: { createdAt: "asc" } },
        payments: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    if (!order) return null;
    return {
      id: order.id,
      number: order.number,
      status: order.status,
      paymentStatus: order.paymentStatus,
      fulfillmentMethod: order.fulfillmentMethod,
      currency: order.currency,
      subtotalCents: order.subtotalCents,
      taxCents: order.taxCents,
      shippingCents: order.shippingCents,
      totalCents: order.totalCents,
      customerEmail: order.customerEmail,
      placedAt: order.placedAt?.toISOString() ?? null,
      createdAt: order.createdAt.toISOString(),
      items: order.items.map((item) => ({
        id: item.id,
        productName: item.productName,
        sku: item.sku,
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
        lineTotalCents: item.quantity * item.unitPriceCents,
      })),
      payment: order.payments[0]
        ? { status: order.payments[0].status, providerSessionId: order.payments[0].providerSessionId }
        : null,
    };
  });
}

export async function listUserOrders(tenantId: string, userId: string) {
  return withPrismaRead(async (prisma) => {
    const orders = await prisma.order.findMany({
      where: { tenantId, customerUserId: userId },
      include: { items: { orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return orders.map((order) => ({
      id: order.id,
      number: order.number,
      status: order.status,
      paymentStatus: order.paymentStatus,
      totalCents: order.totalCents,
      currency: order.currency,
      createdAt: order.createdAt.toISOString(),
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      productNames: Array.from(new Set(order.items.map((item) => item.productName))),
    }));
  });
}
