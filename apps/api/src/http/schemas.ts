import { z } from "zod";

export const CurrencySchema = z.enum(["KES", "USD", "TZS", "UGX", "RWF"]);

export const CreateProductSchema = z.object({
  merchantId: z.string().min(1),
  title: z.string().min(1).max(200),
  description: z.string().max(5000).optional(),
  status: z.enum(["draft", "active", "archived"]).optional(),
  images: z.array(z.string().url()).max(20).optional(),
  variants: z
    .array(
      z.object({
        sku: z.string().min(1).max(64),
        title: z.string().min(1).max(120),
        options: z.record(z.string(), z.string()).optional(),
        priceMajor: z.number().nonnegative(),
        currency: CurrencySchema,
        initialStock: z.number().int().min(0).optional(),
        policy: z.enum(["deny", "continue"]).optional(),
        barcode: z.string().max(64).optional(),
        weightGrams: z.number().int().min(0).optional(),
      }),
    )
    .min(1)
    .max(100),
});

export const AdjustStockSchema = z.object({
  delta: z.number().int(),
});

export const CheckoutSchema = z.object({
  merchantId: z.string().min(1),
  merchantName: z.string().min(1).max(120),
  method: z.enum(["mpesa", "paystack"]),
  lines: z
    .array(
      z.object({ variantId: z.string().min(1), quantity: z.number().int().positive().max(1000) }),
    )
    .min(1)
    .max(100),
  // Storefront supplies a raw phone; the server normalizes to MSISDN.
  customerPhone: z.string().optional(),
  customerEmail: z.string().email().optional(),
  idempotencyKey: z.string().min(8).max(200).optional(),
});

export const RefundSchema = z.object({
  amountMajor: z.number().positive(),
  reason: z.string().max(200).optional(),
  destinationPhone: z.string().optional(),
});

export const ListQuerySchema = z.object({
  status: z.enum(["draft", "active", "archived"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  cursor: z.string().optional(),
});
