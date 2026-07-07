"use client";

import { createContext, useContext, useEffect, useMemo, useReducer } from "react";

export interface CartItem {
  readonly variantId: string;
  readonly productHandle: string;
  readonly title: string;
  readonly unitPriceMinor: string;
  readonly currency: string;
  readonly quantity: number;
}

interface CartState {
  readonly merchantId: string | null;
  readonly items: CartItem[];
}

type CartAction =
  | { type: "add"; item: CartItem; merchantId: string }
  | { type: "setQty"; variantId: string; quantity: number }
  | { type: "remove"; variantId: string }
  | { type: "clear" }
  | { type: "hydrate"; state: CartState };

const STORAGE_KEY = "dukastack.cart.v1";

function reducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case "hydrate":
      return action.state;
    case "add": {
      // A cart belongs to one merchant; switching merchants starts fresh.
      const base =
        state.merchantId === action.merchantId
          ? state
          : { merchantId: action.merchantId, items: [] };
      const existing = base.items.find((i) => i.variantId === action.item.variantId);
      const items = existing
        ? base.items.map((i) =>
            i.variantId === action.item.variantId
              ? { ...i, quantity: i.quantity + action.item.quantity }
              : i,
          )
        : [...base.items, action.item];
      return { merchantId: action.merchantId, items };
    }
    case "setQty":
      return {
        ...state,
        items: state.items
          .map((i) =>
            i.variantId === action.variantId ? { ...i, quantity: Math.max(0, action.quantity) } : i,
          )
          .filter((i) => i.quantity > 0),
      };
    case "remove":
      return { ...state, items: state.items.filter((i) => i.variantId !== action.variantId) };
    case "clear":
      return { merchantId: state.merchantId, items: [] };
    default:
      return state;
  }
}

interface CartContextValue extends CartState {
  add(item: CartItem, merchantId: string): void;
  setQty(variantId: string, quantity: number): void;
  remove(variantId: string): void;
  clear(): void;
  count: number;
  subtotalMinor: bigint;
  currency: string;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, { merchantId: null, items: [] });

  // Persist across reloads so a customer never loses their cart.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) dispatch({ type: "hydrate", state: JSON.parse(raw) as CartState });
    } catch {
      /* ignore corrupt storage */
    }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage may be unavailable (private mode) */
    }
  }, [state]);

  const value = useMemo<CartContextValue>(() => {
    const count = state.items.reduce((n, i) => n + i.quantity, 0);
    const subtotalMinor = state.items.reduce(
      (sum, i) => sum + BigInt(i.unitPriceMinor) * BigInt(i.quantity),
      0n,
    );
    return {
      ...state,
      add: (item, merchantId) => dispatch({ type: "add", item, merchantId }),
      setQty: (variantId, quantity) => dispatch({ type: "setQty", variantId, quantity }),
      remove: (variantId) => dispatch({ type: "remove", variantId }),
      clear: () => dispatch({ type: "clear" }),
      count,
      subtotalMinor,
      currency: state.items[0]?.currency ?? "KES",
    };
  }, [state]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within a CartProvider");
  return ctx;
}
