"use client";

import Image from "next/image";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { useSession } from "@/components/auth/session-provider";
import { cartSubtotal, MAX_PER_ITEM, removeFromCart, updateQuantity, useCart, type CartItem } from "@/lib/cart";
import { formatPrice } from "@/lib/format";

function groupByBrand(items: CartItem[]): [string, CartItem[]][] {
  const groups = new Map<string, CartItem[]>();
  for (const it of items) groups.set(it.brand, [...(groups.get(it.brand) ?? []), it]);
  return [...groups.entries()];
}

export function CartView() {
  const items = useCart();
  const { user } = useSession();
  const subtotal = cartSubtotal(items);
  const next = user ? "/checkout" : `/ingresar?next=${encodeURIComponent("/checkout")}`;

  if (!items.length) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Tu bolsa está vacía</h1>
        <p className="mt-3 text-lg text-muted">Elige una prenda, pruébatela en tu avatar y agrégala aquí.</p>
        <Link href="/" className="mt-8 inline-block rounded-full bg-ink px-7 py-3 font-bold text-white">Ver prendas</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">Tu bolsa</h1>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          {groupByBrand(items).map(([brand, list]) => (
            <section key={brand} className="rounded-2xl bg-surface p-5 ring-1 ring-line">
              <h2 className="text-sm font-semibold text-muted">
                Vendido y enviado por{" "}
                {list[0].store
                  ? <Link href={`/tienda/${list[0].store}`} className="text-ink underline">{brand}</Link>
                  : brand}
              </h2>
              <ul className="mt-3 divide-y divide-line">
                {list.map((it) => (
                  <li key={it.variantId} className="flex gap-4 py-4">
                    <Link href={`/p/${it.slug}`} className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-paper">
                      {it.image && <Image src={it.image} alt={it.name} fill sizes="96px" className="object-cover" />}
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <Link href={`/p/${it.slug}`} className="font-semibold hover:underline">{it.name}</Link>
                      <p className="text-sm text-muted">Talla {it.size} · {it.color}</p>
                      <div className="mt-auto flex items-center gap-3 pt-2">
                        <label className="text-sm">
                          <span className="sr-only">Cantidad de {it.name}</span>
                          <select value={it.quantity} onChange={(e) => updateQuantity(it.variantId, Number(e.target.value))}
                            className="rounded-lg border border-line bg-surface px-2 py-1.5 font-semibold">
                            {Array.from({ length: Math.min(it.stock, MAX_PER_ITEM) }, (_, i) => i + 1).map((n) => (
                              <option key={n} value={n}>{n}</option>
                            ))}
                          </select>
                        </label>
                        <button type="button" onClick={() => removeFromCart(it.variantId)}
                          className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm text-muted hover:text-ink">
                          <Trash2 size={16} /> Quitar
                        </button>
                      </div>
                    </div>
                    <p className="font-bold tabular-nums">{formatPrice(Number(it.price) * it.quantity)}</p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <aside className="h-fit space-y-4 rounded-2xl bg-surface p-5 ring-1 ring-line lg:sticky lg:top-40">
          <div className="flex justify-between text-lg font-bold">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatPrice(subtotal)}</span>
          </div>
          <p className="text-sm text-muted">El envío se calcula con tu dirección en el siguiente paso.</p>
          <Link href={next} className="block rounded-full bg-fucsia py-3.5 text-center font-bold text-white hover:bg-fucsia-dark">
            Continuar con la compra
          </Link>
          {!user && <p className="text-center text-sm text-muted">Te pediremos ingresar para seguir tu pedido.</p>}
        </aside>
      </div>
    </div>
  );
}
