"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Field, Notice } from "@/components/auth/form-ui";
import { RequireRole } from "@/components/auth/require-role";
import { useSession } from "@/components/auth/session-provider";
import { api, ApiError, post } from "@/lib/api";
import { cartSubtotal, useCart, type CartItem } from "@/lib/cart";
import { formatPrice } from "@/lib/format";
import { isLimaZone, type Address, type ShippingRates } from "@/lib/orders";

const EMPTY: Address = { name: "", dni: "", phone: "", department: "Lima", province: "Lima", district: "", address: "", reference: "" };

/** Igual que la API: cada socia envía su paquete, y en Lima es gratis desde cierto monto. */
function shippingFor(items: CartItem[], rates: ShippingRates, lima: boolean): number {
  const byBrand = new Map<string, number>();
  for (const it of items) byBrand.set(it.brand, (byBrand.get(it.brand) ?? 0) + Number(it.price) * it.quantity);
  let total = 0;
  for (const sub of byBrand.values()) {
    if (!lima) total += Number(rates.province);
    else if (!(rates.free_lima_from && sub >= Number(rates.free_lima_from))) total += Number(rates.lima);
  }
  return total;
}

function CheckoutForm() {
  const items = useCart();
  const { user } = useSession();
  const [rates, setRates] = useState<ShippingRates | null>(null);
  const [addr, setAddr] = useState<Address>({ ...EMPTY, name: user?.full_name ?? "", phone: user?.phone ?? "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    api<ShippingRates>("/orders/shipping").then(setRates).catch(() => setError("No pudimos cargar las tarifas de envío."));
    api<Address | null>("/orders/address").then((a) => a && setAddr(a)).catch(() => null);
  }, []);

  const lima = isLimaZone(addr.department, addr.province);
  const subtotal = cartSubtotal(items);
  const shipping = useMemo(() => (rates ? shippingFor(items, rates, lima) : 0), [items, rates, lima]);
  const set = (k: keyof Address) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setAddr((a) => ({ ...a, [k]: e.target.value }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const r = await post<{ code: string; payment_url: string }>("/orders", {
        items: items.map((it) => ({ variant_id: it.variantId, quantity: it.quantity })),
        address: addr,
      });
      window.location.assign(r.payment_url); // a Mercado Pago (o al pago simulado en desarrollo)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sin conexión con el servidor.");
      setPending(false);
    }
  }

  if (!items.length) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Tu bolsa está vacía</h1>
        <Link href="/" className="mt-8 inline-block rounded-full bg-ink px-7 py-3 font-bold text-white">Ver prendas</Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto grid max-w-5xl gap-8 px-4 py-10 lg:grid-cols-[1fr_20rem]">
      <div>
        <h1 className="font-display text-4xl font-extrabold tracking-tight">¿A dónde lo enviamos?</h1>
        <div className="mt-8 space-y-5 rounded-2xl bg-surface p-6 ring-1 ring-line">
          {error && <Notice kind="error">{error}</Notice>}
          <Field label="Nombre de quien recibe" value={addr.name} onChange={set("name")} required minLength={3} autoComplete="name" />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="DNI o carné de extranjería" value={addr.dni} onChange={set("dni")} required inputMode="numeric"
              pattern="\d{8}|[A-Za-z0-9]{9,12}" hint="La agencia lo pide al entregar" />
            <Field label="Celular" type="tel" value={addr.phone} onChange={set("phone")} required pattern="\+?\d{9,15}"
              autoComplete="tel" hint="Para coordinar la entrega" />
          </div>
          <div className="grid gap-5 sm:grid-cols-3">
            <label className="block">
              <span className="text-sm font-semibold">Departamento</span>
              <select value={addr.department} onChange={set("department")} required
                className="mt-1.5 block w-full rounded-xl border border-line bg-surface px-4 py-3 text-[15px] outline-none focus:border-ink">
                {(rates?.departments ?? [addr.department]).map((d) => <option key={d}>{d}</option>)}
              </select>
            </label>
            <Field label="Provincia" value={addr.province} onChange={set("province")} required minLength={2} />
            <Field label="Distrito" value={addr.district} onChange={set("district")} required minLength={2} />
          </div>
          <Field label="Dirección" value={addr.address} onChange={set("address")} required minLength={5}
            autoComplete="street-address" placeholder="Av., calle o jirón, número, dpto." />
          <Field label="Referencia (opcional)" value={addr.reference} onChange={set("reference")} placeholder="Frente al parque, puerta verde…" />
        </div>
      </div>

      <aside className="h-fit space-y-3 rounded-2xl bg-surface p-5 ring-1 ring-line lg:sticky lg:top-40 lg:mt-[4.5rem]">
        <h2 className="font-display text-xl font-bold">Resumen</h2>
        <ul className="space-y-1 text-sm">
          {items.map((it) => (
            <li key={it.variantId} className="flex justify-between gap-3">
              <span className="min-w-0 truncate">{it.quantity} × {it.name} ({it.size})</span>
              <span className="tabular-nums">{formatPrice(Number(it.price) * it.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="space-y-1 border-t border-line pt-3 text-sm">
          <p className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{formatPrice(subtotal)}</span></p>
          <p className="flex justify-between">
            <span>Envío {lima ? "en Lima" : "a provincia"}</span>
            <span className="tabular-nums">{rates ? (shipping ? formatPrice(shipping) : "Gratis") : "…"}</span>
          </p>
        </div>
        <p className="flex justify-between border-t border-line pt-3 text-lg font-bold">
          <span>Total</span><span className="tabular-nums">{formatPrice(subtotal + shipping)}</span>
        </p>
        <button type="submit" disabled={pending || !rates}
          className="w-full rounded-full bg-fucsia py-3.5 font-bold text-white hover:bg-fucsia-dark disabled:opacity-60">
          {pending ? "Un momento…" : "Pagar con Mercado Pago"}
        </button>
        <p className="text-center text-xs text-muted">Tarjeta, Yape y más. Te llevamos a la página segura de Mercado Pago.</p>
      </aside>
    </form>
  );
}

export function Checkout() {
  return (
    <RequireRole>
      <CheckoutForm />
    </RequireRole>
  );
}
