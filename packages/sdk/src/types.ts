/**
 * Wire types mirroring the API's serialized responses. Hand-authored (rather than
 * generated) so the SDK has zero build dependencies and can ship standalone; kept
 * in lockstep with `apps/api/src/http/serializers.ts` and covered by the API's
 * contract tests.
 */
export interface MoneyDTO {
  readonly minorUnits: string;
  readonly currency: string;
  readonly major: number;
  readonly display: string;
}

export type ProductStatus = "draft" | "active" | "archived";

export interface VariantDTO {
  readonly id: string;
  readonly sku: string;
  readonly title: string;
  readonly options: Record<string, string>;
  readonly price: MoneyDTO;
}

export interface ProductDTO {
  readonly id: string;
  readonly merchantId: string;
  readonly title: string;
  readonly handle: string;
  readonly description: string;
  readonly status: ProductStatus;
  readonly images: readonly string[];
  readonly variants: readonly VariantDTO[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type PaymentStatus =
  | "pending"
  | "processing"
  | "paid"
  | "failed"
  | "partially_refunded"
  | "refunded";

export interface RefundDTO {
  readonly id: string;
  readonly amount: MoneyDTO;
  readonly status: "pending" | "processing" | "succeeded" | "failed";
  readonly reason: string | null;
}

export interface PaymentDTO {
  readonly id: string;
  readonly orderId: string;
  readonly status: PaymentStatus;
  readonly provider: "mpesa" | "paystack";
  readonly amount: MoneyDTO;
  readonly providerRef: string | null;
  readonly providerTransactionId: string | null;
  readonly refunds: readonly RefundDTO[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface OrderLineDTO {
  readonly variantId: string;
  readonly title: string;
  readonly sku: string;
  readonly quantity: number;
  readonly unitPrice: MoneyDTO;
  readonly lineTotal: MoneyDTO;
}

export interface OrderDTO {
  readonly id: string;
  readonly merchantId: string;
  readonly merchantName: string;
  readonly status: string;
  readonly currency: string;
  readonly subtotal: MoneyDTO;
  readonly lines: readonly OrderLineDTO[];
  readonly customer: { readonly phone: string } | null;
  readonly payment: PaymentDTO | null;
  readonly createdAt: string;
}

export interface CheckoutRequest {
  readonly merchantId: string;
  readonly merchantName: string;
  readonly method: "mpesa" | "paystack";
  readonly lines: ReadonlyArray<{ variantId: string; quantity: number }>;
  readonly customerPhone?: string;
  readonly customerEmail?: string;
  readonly idempotencyKey?: string;
}

export interface CheckoutResponse {
  readonly order: OrderDTO;
  readonly payment: PaymentDTO;
}

export interface CreateProductRequest {
  readonly merchantId: string;
  readonly title: string;
  readonly description?: string;
  readonly status?: ProductStatus;
  readonly images?: readonly string[];
  readonly variants: ReadonlyArray<{
    sku: string;
    title: string;
    options?: Record<string, string>;
    priceMajor: number;
    currency: string;
    initialStock?: number;
    policy?: "deny" | "continue";
  }>;
}
