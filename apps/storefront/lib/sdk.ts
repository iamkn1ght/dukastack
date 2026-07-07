import { DukastackClient } from "@dukastack/sdk";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8080";

/**
 * A single browser/runtime SDK instance. The storefront uses only public
 * (unauthenticated) endpoints — catalog reads, checkout, payment status — so no
 * API key is ever shipped to the client.
 */
export const sdk = new DukastackClient({ baseUrl: API_BASE });

export function serverSdk(): DukastackClient {
  // Server components can point at an internal API URL if one is provided.
  return new DukastackClient({ baseUrl: process.env.API_INTERNAL_BASE ?? API_BASE });
}
