/**
 * Safaricom Daraja API wire types (STK Push / Lipa na M-Pesa Online + B2C).
 * Names mirror the official request/response fields exactly so the mapping to
 * Daraja's docs is one-to-one and auditable.
 */

export type DarajaEnvironment = "sandbox" | "production";

export interface DarajaB2CConfig {
  readonly shortcode: string;
  readonly initiatorName: string;
  /** RSA-encrypted initiator password (computed once per environment; see docs). */
  readonly securityCredential: string;
  readonly resultUrl: string;
  readonly timeoutUrl: string;
}

export interface DarajaConfig {
  readonly environment: DarajaEnvironment;
  readonly consumerKey: string;
  readonly consumerSecret: string;
  readonly shortcode: string;
  readonly passkey: string;
  /** Paybill vs Buy-Goods (Till) changes the STK TransactionType. */
  readonly transactionType: "paybill" | "till";
  readonly callbackUrl: string;
  /** Secret path token appended to the callback URL to harden it against forgery. */
  readonly callbackToken: string;
  readonly b2c?: DarajaB2CConfig;
}

export interface OAuthTokenResponse {
  readonly access_token: string;
  readonly expires_in: string; // Daraja returns this as a string of seconds
}

export interface StkPushRequest {
  readonly BusinessShortCode: string;
  readonly Password: string;
  readonly Timestamp: string;
  readonly TransactionType: "CustomerPayBillOnline" | "CustomerBuyGoodsOnline";
  readonly Amount: string;
  readonly PartyA: string;
  readonly PartyB: string;
  readonly PhoneNumber: string;
  readonly CallBackURL: string;
  readonly AccountReference: string;
  readonly TransactionDesc: string;
}

export interface StkPushSuccess {
  readonly MerchantRequestID: string;
  readonly CheckoutRequestID: string;
  readonly ResponseCode: string; // "0" on accept
  readonly ResponseDescription: string;
  readonly CustomerMessage: string;
}

export interface StkPushError {
  readonly requestId?: string;
  readonly errorCode: string;
  readonly errorMessage: string;
}

export interface StkCallbackItem {
  readonly Name: string;
  readonly Value?: string | number;
}

export interface StkCallback {
  readonly Body: {
    readonly stkCallback: {
      readonly MerchantRequestID: string;
      readonly CheckoutRequestID: string;
      readonly ResultCode: number;
      readonly ResultDesc: string;
      readonly CallbackMetadata?: { readonly Item: readonly StkCallbackItem[] };
    };
  };
}

export interface B2CRequest {
  readonly InitiatorName: string;
  readonly SecurityCredential: string;
  readonly CommandID: "BusinessPayment";
  readonly Amount: string;
  readonly PartyA: string;
  readonly PartyB: string;
  readonly Remarks: string;
  readonly QueueTimeOutURL: string;
  readonly ResultURL: string;
  readonly Occassion: string;
}

export interface B2CAccepted {
  readonly ConversationID: string;
  readonly OriginatorConversationID: string;
  readonly ResponseCode: string; // "0" on accept
  readonly ResponseDescription: string;
}
