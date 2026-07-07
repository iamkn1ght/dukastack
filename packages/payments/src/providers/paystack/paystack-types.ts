export interface PaystackConfig {
  readonly secretKey: string;
  readonly publicKey: string;
  /** Where Paystack redirects after inline checkout (optional). */
  readonly callbackUrl?: string;
  readonly baseUrl?: string; // override for tests
}

export interface PaystackInitializeResponse {
  readonly status: boolean;
  readonly message: string;
  readonly data?: {
    readonly authorization_url: string;
    readonly access_code: string;
    readonly reference: string;
  };
}

export interface PaystackWebhookEvent {
  readonly event: string; // e.g. "charge.success"
  readonly data: {
    readonly reference: string;
    readonly amount: number; // subunits
    readonly currency: string;
    readonly status: string; // "success"
    readonly id?: number;
  };
}

export interface PaystackRefundResponse {
  readonly status: boolean;
  readonly message: string;
  readonly data?: { readonly id: number; readonly status: string };
}
