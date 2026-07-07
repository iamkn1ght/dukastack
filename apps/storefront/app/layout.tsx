import type { Metadata, Viewport } from "next";
import "./globals.css";
import { CartProvider } from "@/lib/cart";

export const metadata: Metadata = {
  title: "Dukastack Store",
  description: "Shop and pay with M-Pesa — fast, on-site checkout.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#10322a",
};

/**
 * Root layout. Fonts are loaded via a preconnected stylesheet link (Fraunces /
 * Inter / JetBrains Mono) matching the brand; `font-display: swap` keeps text
 * visible immediately for the CWV floor (STF-4).
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <a href="#main" className="visually-hidden">
          Skip to content
        </a>
        <CartProvider>
          <main id="main">{children}</main>
        </CartProvider>
      </body>
    </html>
  );
}
