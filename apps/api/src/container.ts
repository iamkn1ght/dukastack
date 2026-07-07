import {
  FetchHttpClient,
  systemClock,
  type Clock,
  type HttpClient,
  type Logger,
  type Msisdn,
} from "@dukastack/core";
import {
  CatalogService,
  InMemoryInventoryRepository,
  InMemoryProductRepository,
  type InventoryRepository,
  type ProductRepository,
} from "@dukastack/catalog";
import {
  DarajaProvider,
  InMemoryIdempotencyStore,
  InMemoryPaymentRepository,
  InMemoryReplayGuard,
  PaymentService,
  PaystackProvider,
  type IdempotencyStore,
  type PaymentProvider,
  type PaymentRepository,
  type ProviderName,
  type ReplayGuard,
} from "@dukastack/payments";
import { meterTakeRate } from "@dukastack/reconciliation";
import {
  CommsService,
  InMemoryMessageSender,
  InMemorySendOnceGuard,
  TodokuSender,
  type MessageSender,
  type SendOnceGuard,
} from "@dukastack/comms";
import {
  PostgresIdempotencyStore,
  PostgresInventoryRepository,
  PostgresPaymentRepository,
  PostgresProductRepository,
  PostgresReplayGuard,
  PostgresSendOnceGuard,
  type Db,
} from "@dukastack/postgres";
import type { AppConfig } from "./config.js";
import { InMemoryOrderRepository, type OrderRepository } from "./orders/order.js";
import { InMemoryFeeStore, type FeeStore } from "./orders/fee-store.js";
import { PostgresOrderRepository } from "./orders/postgres-order-repository.js";
import { PostgresFeeStore } from "./orders/postgres-fee-store.js";
import { CheckoutService } from "./services/checkout-service.js";
import { formatMoney } from "./util/format.js";

export interface ContainerOverrides {
  readonly httpClient?: HttpClient;
  readonly messageSender?: MessageSender;
  readonly clock?: Clock;
  /** When provided, the engine persists to Postgres instead of in-memory stores. */
  readonly db?: Db;
}

/**
 * Composition root. The single place concrete adapters are chosen and wired —
 * everything downstream depends on interfaces. Swapping the in-memory stores for
 * Postgres/Supabase adapters is a change to this file alone.
 *
 * The in-memory repositories are production-shaped (they honour the same atomic
 * contracts) and are the correct default for local/dev and the automated Done
 * test; the Postgres adapters implement the identical ports for staging/prod.
 */
export interface Container {
  readonly config: AppConfig;
  readonly clock: Clock;
  readonly catalog: CatalogService;
  readonly payments: PaymentService;
  readonly checkout: CheckoutService;
  readonly comms: CommsService;
  readonly orders: OrderRepository;
  readonly fees: FeeStore;
  readonly paymentRepo: PaymentRepository;
  readonly persistence: "memory" | "postgres";
}

export function buildContainer(
  config: AppConfig,
  logger: Logger,
  overrides: ContainerOverrides = {},
): Container {
  const clock = overrides.clock ?? systemClock;
  const http = overrides.httpClient ?? new FetchHttpClient();
  const db = overrides.db;

  // --- Persistence: one switch selects the whole adapter set (ports & adapters) ---
  const productRepo: ProductRepository = db
    ? new PostgresProductRepository(db)
    : new InMemoryProductRepository();
  const inventoryRepo: InventoryRepository = db
    ? new PostgresInventoryRepository(db)
    : new InMemoryInventoryRepository();
  const paymentRepo: PaymentRepository = db
    ? new PostgresPaymentRepository(db)
    : new InMemoryPaymentRepository();
  const orders: OrderRepository = db
    ? new PostgresOrderRepository(db)
    : new InMemoryOrderRepository();
  const fees: FeeStore = db ? new PostgresFeeStore(db) : new InMemoryFeeStore();
  const idempotency: IdempotencyStore = db
    ? new PostgresIdempotencyStore(db, clock)
    : new InMemoryIdempotencyStore(clock);
  const replayGuard: ReplayGuard = db
    ? new PostgresReplayGuard(db, clock)
    : new InMemoryReplayGuard(clock);
  const sendOnceGuard: SendOnceGuard = db
    ? new PostgresSendOnceGuard(db)
    : new InMemorySendOnceGuard();

  // --- Catalog ---
  const catalog = new CatalogService({ products: productRepo, inventory: inventoryRepo, clock });

  // --- Comms ---
  const messageSender: MessageSender =
    overrides.messageSender ??
    (config.todoku.apiKey ? new TodokuSender(config.todoku, http) : new InMemoryMessageSender());
  const comms = new CommsService({
    sender: messageSender,
    guard: sendOnceGuard,
    logger,
    defaultChannel: "sms",
  });

  // --- Payment providers (swappable modules) ---
  const providers: Partial<Record<ProviderName, PaymentProvider>> = {
    mpesa: new DarajaProvider(
      {
        environment: config.mpesa.environment,
        consumerKey: config.mpesa.consumerKey,
        consumerSecret: config.mpesa.consumerSecret,
        shortcode: config.mpesa.shortcode,
        passkey: config.mpesa.passkey,
        transactionType: config.mpesa.transactionType,
        callbackUrl: config.mpesa.callbackUrl,
        callbackToken: config.mpesa.callbackToken,
        ...(config.mpesa.b2c ? { b2c: config.mpesa.b2c } : {}),
      },
      http,
      clock,
    ),
  };
  if (config.paystack) {
    providers.paystack = new PaystackProvider(config.paystack, http);
  }

  // --- Payment service with side-effect listener (inventory, comms, metering) ---
  const payments = new PaymentService({
    repo: paymentRepo,
    providers,
    idempotency,
    replayGuard,
    clock,
    logger,
    listener: {
      onPaid: async (payment) => {
        // 1. Goods leave the warehouse (commit the held reservation).
        await catalog.commitOrder(payment.orderId);
        // 2. Meter the take-rate (REC-3) — runs from day one, 0 bps in MVP.
        await fees.record(meterTakeRate(payment, config.takeRateBps, clock));
        // 3. Confirm to the customer over SMS/WhatsApp (MSG-1).
        if (payment.customerMsisdn) {
          await comms.sendOrderConfirmation({
            to: payment.customerMsisdn as Msisdn,
            merchantName: payment.metadata["merchantName"] ?? "Your store",
            orderNumber: payment.orderId,
            amountText: formatMoney(payment.amount),
            reference: payment.orderId,
          });
        }
      },
      onFailed: async (payment) => {
        // Return the held stock so a failed STK never locks inventory.
        await catalog.releaseOrder(payment.orderId);
      },
      onAmountMismatch: (payment, settled) => {
        logger.error("reconciliation.amount_mismatch", {
          orderId: payment.orderId,
          expected: payment.amount.toString(),
          settled: settled.toString(),
        });
      },
    },
  });

  const checkout = new CheckoutService(catalog, payments, orders, clock);

  return {
    config,
    clock,
    catalog,
    payments,
    checkout,
    comms,
    orders,
    fees,
    paymentRepo,
    persistence: db ? "postgres" : "memory",
  };
}
