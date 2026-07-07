/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The storefront is served per-merchant; the API base is injected at build/deploy.
  env: {
    NEXT_PUBLIC_API_BASE: process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8080",
  },
  experimental: {
    // Ship only what the route needs — keeps the mobile bundle small (STF-4/CWV).
    optimizePackageImports: ["@dukastack/sdk"],
  },
};

export default nextConfig;
