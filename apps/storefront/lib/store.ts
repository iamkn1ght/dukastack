/**
 * The reference storefront is deployed once per merchant (the theme a merchant's
 * catalog "drops into"), so the merchant identity is deployment config, not a URL
 * segment. This keeps URLs clean (`/`, `/products/[handle]`, `/checkout`) and
 * gives the confirmation SMS a real store name.
 */
export const store = {
  merchantId: process.env.NEXT_PUBLIC_MERCHANT_ID ?? "mch_demo",
  merchantName: process.env.NEXT_PUBLIC_MERCHANT_NAME ?? "Dukastack Demo Store",
};
