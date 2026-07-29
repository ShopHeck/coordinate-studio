export type CheckoutGatewayLine = {
  productName: string;
  sku: string;
  quantity: number;
  unitPriceCents: number;
};

export type CreateCheckoutGatewayInput = {
  idempotencyKey: string;
  orderId: string;
  orderNumber: string;
  paymentId: string;
  tenantId: string;
  cartId: string;
  customerEmail: string;
  currency: string;
  baseUrl: string;
  lines: CheckoutGatewayLine[];
};

export type CheckoutGatewaySession = {
  id: string;
  url: string;
  expiresAt: Date;
};

export class PaymentGatewayError extends Error {
  constructor(public readonly code: string, public readonly ambiguous: boolean) {
    super(code);
  }
}

export interface PaymentGateway {
  createCheckoutSession(input: CreateCheckoutGatewayInput): Promise<CheckoutGatewaySession>;
  expireCheckoutSession(sessionId: string): Promise<void>;
}
