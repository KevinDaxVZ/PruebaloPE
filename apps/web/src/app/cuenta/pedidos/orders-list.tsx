"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { RequireRole } from "@/components/auth/require-role";
import { api } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { formatDate, orderLabel, type OrderSummary } from "@/lib/orders";

function List() {
  const [orders, setOrders] = useState<OrderSummary[] | null>(null);
  useEffect(() => {
    api<OrderSummary[]>("/orders").then(setOrders).catch(() => setOrders([]));
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">Mis pedidos</h1>
      {!orders ? (
        <p className="mt-8 text-muted">Cargando…</p>
      ) : !orders.length ? (
        <div className="mt-8 rounded-2xl bg-surface p-8 text-center ring-1 ring-line">
          <p className="text-lg text-muted">Aún no tienes pedidos.</p>
          <Link href="/" className="mt-6 inline-block rounded-full bg-ink px-7 py-3 font-bold text-white">Ver prendas</Link>
        </div>
      ) : (
        <ul className="mt-8 space-y-3">
          {orders.map((o) => (
            <li key={o.code}>
              <Link href={`/cuenta/pedidos/${o.code}`}
                className="flex items-center gap-4 rounded-2xl bg-surface p-4 ring-1 ring-line hover:ring-ink">
                <span className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-paper">
                  {o.image_url && <Image src={o.image_url} alt="" fill sizes="64px" className="object-cover" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-muted">Pedido {o.code}, {formatDate(o.created_at)}</span>
                  <span className="block font-bold">{orderLabel(o.status, o.package_statuses)}</span>
                  <span className="block text-sm">{o.items} {o.items === 1 ? "prenda" : "prendas"} · {formatPrice(o.total)}</span>
                </span>
                <ChevronRight className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function OrdersList() {
  return (
    <RequireRole>
      <List />
    </RequireRole>
  );
}
