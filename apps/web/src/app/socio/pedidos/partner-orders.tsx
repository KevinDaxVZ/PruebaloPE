"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Notice } from "@/components/auth/form-ui";
import { RequireRole } from "@/components/auth/require-role";
import { Timeline } from "@/components/orders/timeline";
import { api, ApiError, post } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { CARRIER_LABEL, formatDate, PACKAGE_LABEL, type Carrier, type PackageStatus, type PartnerPackage } from "@/lib/orders";

const FILTERS: { label: string; match: (s: PackageStatus | null) => boolean }[] = [
  { label: "Por enviar", match: (s) => s === "paid" || s === "preparing" },
  { label: "En camino", match: (s) => s === "shipped" },
  { label: "Entregados", match: (s) => s === "delivered" || s === "cancelled" },
];

function ShipForm({ onShip }: { onShip: (carrier: Carrier, code: string) => Promise<void> }) {
  const [carrier, setCarrier] = useState<Carrier>("shalom");
  const [code, setCode] = useState("");
  const needsCode = carrier === "shalom" || carrier === "olva";
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); onShip(carrier, code); }}>
      <label className="text-sm">
        <span className="font-semibold">Empresa</span>
        <select value={carrier} onChange={(e) => setCarrier(e.target.value as Carrier)}
          className="mt-1 block rounded-xl border border-line bg-surface px-3 py-2.5">
          {(Object.keys(CARRIER_LABEL) as Carrier[]).map((c) => <option key={c} value={c}>{CARRIER_LABEL[c]}</option>)}
        </select>
      </label>
      <label className="min-w-40 flex-1 text-sm">
        <span className="font-semibold">Código de seguimiento{needsCode ? "" : " (opcional)"}</span>
        <input value={code} onChange={(e) => setCode(e.target.value)} required={needsCode} maxLength={60}
          className="mt-1 block w-full rounded-xl border border-line bg-surface px-3 py-2.5 font-mono" />
      </label>
      <button type="submit" className="rounded-full bg-ink px-5 py-2.5 font-bold text-white">Marcar como enviado</button>
    </form>
  );
}

function PackageCard({ pkg, onChange }: { pkg: PartnerPackage; onChange: (p: PartnerPackage) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [shipping, setShipping] = useState(false);

  async function update(status: PackageStatus, extra: { carrier?: Carrier; tracking_code?: string } = {}) {
    setError(null);
    try {
      onChange(await post<PartnerPackage>(`/partner/orders/${pkg.id}/status`, { status, ...extra }));
      setShipping(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Sin conexión con el servidor.");
    }
  }

  const net = Number(pkg.subtotal) - Number(pkg.commission);
  return (
    <article className="space-y-4 rounded-2xl bg-surface p-5 ring-1 ring-line">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Pedido {pkg.order_code}</h2>
        <p className="text-sm text-muted">{formatDate(pkg.created_at)} · {pkg.status ? PACKAGE_LABEL[pkg.status] : ""}</p>
      </header>
      {error && <Notice kind="error">{error}</Notice>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="text-sm">
          <p className="font-semibold">Enviar a</p>
          <p>{pkg.ship_name} · DNI {pkg.ship_dni}</p>
          <p><a href={`tel:${pkg.ship_phone}`} className="underline">{pkg.ship_phone}</a></p>
          <p className="text-muted">{pkg.address}, {pkg.district}, {pkg.province}, {pkg.department}</p>
          {pkg.reference && <p className="text-muted">Ref.: {pkg.reference}</p>}
        </div>
        <div className="text-sm">
          <p className="font-semibold">Prendas</p>
          <ul>
            {pkg.items.map((it) => (
              <li key={`${it.product_slug}-${it.size}`}>{it.quantity} × {it.product_name} · talla {it.size} · {it.color_name}</li>
            ))}
          </ul>
          <p className="mt-2 text-muted">
            Venta {formatPrice(pkg.subtotal)} · comisión {formatPrice(pkg.commission)} · <b className="text-ink">recibes {formatPrice(net)}</b>
          </p>
        </div>
      </div>

      <Timeline pkg={pkg} />

      <div className="flex flex-wrap gap-3 border-t border-line pt-4">
        {pkg.status === "paid" && !shipping && (
          <button type="button" onClick={() => update("preparing")} className="rounded-full px-5 py-2.5 font-bold ring-1 ring-ink">
            Empezar a preparar
          </button>
        )}
        {(pkg.status === "paid" || pkg.status === "preparing") && (shipping
          ? <ShipForm onShip={(carrier, code) => update("shipped", { carrier, tracking_code: code })} />
          : <button type="button" onClick={() => setShipping(true)} className="rounded-full bg-ink px-5 py-2.5 font-bold text-white">
              Ya lo envié
            </button>)}
        {pkg.status === "shipped" && (
          <button type="button" onClick={() => update("delivered")} className="rounded-full bg-ink px-5 py-2.5 font-bold text-white">
            Marcar como entregado
          </button>
        )}
      </div>
    </article>
  );
}

function Orders() {
  const [packages, setPackages] = useState<PartnerPackage[] | null>(null);
  const [filter, setFilter] = useState(0);
  useEffect(() => {
    api<PartnerPackage[]>("/partner/orders").then(setPackages).catch(() => setPackages([]));
  }, []);
  const shown = packages?.filter((p) => FILTERS[filter].match(p.status)) ?? [];

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Link href="/socio" className="text-sm text-muted hover:underline">Panel de socia</Link>
      <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight">Pedidos</h1>
      <div role="tablist" className="mt-6 flex gap-2">
        {FILTERS.map((f, i) => {
          const n = packages?.filter((p) => f.match(p.status)).length ?? 0;
          return (
            <button key={f.label} role="tab" aria-selected={i === filter} type="button" onClick={() => setFilter(i)}
              className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 ${i === filter ? "bg-ink text-white ring-ink" : "ring-line"}`}>
              {f.label} ({n})
            </button>
          );
        })}
      </div>
      <div className="mt-6 space-y-4">
        {!packages ? <p className="text-muted">Cargando…</p>
          : !shown.length ? <p className="rounded-2xl bg-surface p-8 text-center text-muted ring-1 ring-line">No hay pedidos aquí.</p>
          : shown.map((p) => (
            <PackageCard key={p.id} pkg={p} onChange={(np) => setPackages((list) => list!.map((x) => (x.id === np.id ? np : x)))} />
          ))}
      </div>
    </div>
  );
}

export function PartnerOrders() {
  return (
    <RequireRole roles={["partner"]}>
      <Orders />
    </RequireRole>
  );
}
