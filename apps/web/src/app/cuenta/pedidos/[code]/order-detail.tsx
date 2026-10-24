"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Notice } from "@/components/auth/form-ui";
import { RequireRole } from "@/components/auth/require-role";
import { Timeline } from "@/components/orders/timeline";
import { api, ApiError } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { formatDate, orderLabel, type Order } from "@/lib/orders";

function Detail() {
  const { code } = useParams<{ code: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Order>(`/orders/${code}`).then(setOrder)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Sin conexión con el servidor."));
  }, [code]);

  if (error) return <div className="mx-auto max-w-2xl px-4 py-12"><Notice kind="error">{error}</Notice></div>;
  if (!order) return <p className="mx-auto max-w-2xl px-4 py-12 text-muted">Cargando…</p>;

  const multi = order.packages.length > 1;
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div>
        <Link href="/cuenta/pedidos" className="text-sm text-muted hover:underline">Mis pedidos</Link>
        <p className="mt-3 text-muted">Pedido {order.code}, {formatDate(order.created_at)}</p>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">{orderLabel(order.status, order.packages.map((p) => p.status))}</h1>
        {multi && order.status === "paid" && (
          <p className="mt-1 text-sm text-muted">Llega en {order.packages.length} paquetes: cada tienda envía el suyo.</p>
        )}
      </div>

      {order.status === "pending_payment" && order.payment_url && (
        <div className="rounded-2xl bg-azafran/30 p-5">
          <p className="font-semibold">Este pedido aún no está pagado.</p>
          <a href={order.payment_url} className="mt-3 inline-block rounded-full bg-fucsia px-6 py-2.5 font-bold text-white">Pagar ahora</a>
        </div>
      )}

      {order.packages.map((pkg) => (
        <section key={pkg.id} className="space-y-5 rounded-2xl bg-surface p-5 ring-1 ring-line">
          <h2 className="font-display text-xl font-bold">{multi ? `Paquete de ${pkg.partner_name}` : pkg.partner_name}</h2>
          {order.status === "paid" && <Timeline pkg={pkg} />}
          <ul className="divide-y divide-line">
            {pkg.items.map((it) => (
              <li key={`${it.product_slug}-${it.size}`} className="flex items-center gap-4 py-3">
                <span className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-paper">
                  {it.image_url && <Image src={it.image_url} alt="" fill sizes="56px" className="object-cover" />}
                </span>
                <span className="min-w-0 flex-1">
                  <Link href={`/p/${it.product_slug}`} className="block font-semibold hover:underline">{it.product_name}</Link>
                  <span className="text-sm text-muted">Talla {it.size} · {it.color_name} · {it.quantity} × {formatPrice(it.unit_price)}</span>
                </span>
                <span className="font-bold tabular-nums">{formatPrice(Number(it.unit_price) * it.quantity)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section className="rounded-2xl bg-surface p-5 ring-1 ring-line">
        <h2 className="font-display text-xl font-bold">Envío a</h2>
        <p className="mt-2">{order.ship_name} · {order.ship_phone}</p>
        <p className="text-muted">{order.address}, {order.district}, {order.province}, {order.department}</p>
        {order.reference && <p className="mt-2 rounded-xl bg-paper px-4 py-2 text-sm">“{order.reference}”</p>}
      </section>

      <section className="space-y-1 rounded-2xl bg-surface p-5 ring-1 ring-line">
        <p className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{formatPrice(order.subtotal)}</span></p>
        <p className="flex justify-between"><span>Envío</span><span className="tabular-nums">{Number(order.shipping) ? formatPrice(order.shipping) : "Gratis"}</span></p>
        <p className="flex justify-between border-t border-line pt-2 text-lg font-bold"><span>Total</span><span className="tabular-nums">{formatPrice(order.total)}</span></p>
        <p className="text-sm text-muted">{order.status === "paid" ? "Pagado con Mercado Pago." : "Se paga con Mercado Pago."}</p>
      </section>
    </div>
  );
}

export function OrderDetail() {
  return (
    <RequireRole>
      <Detail />
    </RequireRole>
  );
}
