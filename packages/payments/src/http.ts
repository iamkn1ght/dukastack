/**
 * The HTTP port now lives in `@dukastack/core` so payments and comms share one
 * definition. Re-exported here to keep `@dukastack/payments`'s public surface
 * (and existing provider imports of `./http.js`) unchanged.
 */
export { FetchHttpClient } from "@dukastack/core";
export type { HttpClient, HttpRequest, HttpResponse } from "@dukastack/core";
