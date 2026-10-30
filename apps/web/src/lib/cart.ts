// Carrito en este navegador (funciona sin sesión). Precio y stock se vuelven a validar en la API al pagar.
import { useSyncExternalStore } from "react";

export type CartItem = {
  variantId: number;
  quantity: number;
  slug: string;
  name: string;
  brand: string;
  size: string;
  color: string;
  price: string;
  image: string | null;
  stock: number;
  store?: string; // slug de la socia (link a su tienda en la bolsa)
};

const KEY = "pruebatelo.cart";
const EVENT = "pruebatelo:cart";
export const MAX_PER_ITEM = 10;
const EMPTY: CartItem[] = [];

let cachedRaw: string | null = null;
let cached: CartItem[] = EMPTY;

export function getCart(): CartItem[] {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // almacenamiento bloqueado: carrito vacío
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cached = raw ? (JSON.parse(raw) as CartItem[]) : EMPTY;
    } catch {
      cached = EMPTY;
    }
  }
  return cached;
}

function setCart(items: CartItem[]) {
  try {
    if (items.length) localStorage.setItem(KEY, JSON.stringify(items));
    else localStorage.removeItem(KEY);
  } catch {
    // almacenamiento lleno o bloqueado
  }
  window.dispatchEvent(new Event(EVENT));
}

const cap = (n: number, stock: number) => Math.max(1, Math.min(n, stock, MAX_PER_ITEM));

export function addToCart(item: Omit<CartItem, "quantity">, quantity = 1) {
  const items = getCart();
  const prev = items.find((x) => x.variantId === item.variantId);
  const next = prev
    ? items.map((x) => (x === prev ? { ...item, quantity: cap(prev.quantity + quantity, item.stock) } : x))
    : [...items, { ...item, quantity: cap(quantity, item.stock) }];
  setCart(next);
}

export function updateQuantity(variantId: number, quantity: number) {
  setCart(getCart().map((x) => (x.variantId === variantId ? { ...x, quantity: cap(quantity, x.stock) } : x)));
}

export function removeFromCart(variantId: number) {
  setCart(getCart().filter((x) => x.variantId !== variantId));
}

export function clearCart() {
  setCart([]);
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange); // otra pestaña
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Carrito reactivo; en el servidor (y antes de hidratar) está vacío. */
export function useCart(): CartItem[] {
  return useSyncExternalStore(subscribe, getCart, () => EMPTY);
}

export const cartCount = (items: CartItem[]) => items.reduce((n, x) => n + x.quantity, 0);
export const cartSubtotal = (items: CartItem[]) => items.reduce((n, x) => n + Number(x.price) * x.quantity, 0);
