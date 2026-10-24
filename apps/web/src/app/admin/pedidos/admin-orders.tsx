"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RequireRole } from "@/components/auth/require-role";
import { api } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import { CARRIER_LABEL, formatDate, orderLabel, PACKAGE_LABEL, type AdminOrder } from "@/lib/orders";

function Orders() {
  const [orders, setOrders] = useState<AdminOrder[] | null>(null);
  const [onlyPaid, setOnlyPaid] = useState(true);
  useEffect(() => {
    api<AdminOrder[]>(`/admin/orders?only_paid=${onlyPaid}`).then(setOrders).catch(() => setOrders([]));
  }, [onlyPaid]);

  const paid = orders?.filter((o) => o.status === "paid") ?? [];
  const sold = paid.reduce((n, o) => n + Number(o.total), 0);
  const commission = paid.reduce((n, o) => n + Number(o.commission), 0);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Link href="/cuenta" className="text-sm text-muted hover:underline">Mi cuenta</Link>
      <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight">Pedidos</h1>
      <div className="mt-6 flex flex-wrap items-center gap-6">
        <p><span className="text-sm text-muted">Cobrado</span><br /><b className="text-2xl tabular-nums">{formatPrice(sold)}</b></p>
        <p><span className="text-sm text-muted">Tu comisión</span><br /><b className="text-2xl tabular-nums">{formatPrice(commission)}</b></p>
        <label className="ml-auto flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyPaid} onChange={(e) => setOnlyPaid(e.target.checked)} className="size-4 accent-fucsia" />
          Solo pagados
        </label>
      </div>
      <p className="mt-2 text-sm text-muted">Últimos 200 pedidos. A cada socia le corresponde su venta menos la comisión (sin el envío, que cobra ella).</p>

      <div className="mt-6 overflow-x-auto rounded-2xl bg-surface ring-1 ring-line">
        <table className="w-full min-w-[44rem] text-sm">
          <thead className="text-left text-muted">
            <tr>{["Pedido", "Cliente", "Estado", "Paquetes", "Total", "Comisión"].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {!orders ? (
              <tr><td colSpan={6} className="px-4 py-6 text-muted">Cargando…</td></tr>
            ) : !orders.length ? (
              <tr><td colSpan={6} className="px-4 py-6 text-muted">Todavía no hay pedidos.</td></tr>
            ) : orders.map((o) => (
              <tr key={o.code} className="border-t border-line align-top">
                <td className="px-4 py-3"><b className="font-mono">{o.code}</b><br /><span className="text-muted">{formatDate(o.created_at)}</span></td>
                <td className="px-4 py-3">{o.ship_name}<br /><span className="text-muted">{o.customer_email}</span></td>
                <td className="px-4 py-3">{orderLabel(o.status, o.packages.map((p) => p.status))}</td>
                <td className="px-4 py-3">
                  {o.packages.map((p) => (
                    <p key={p.id}>
                      {p.partner_name}: {p.status ? PACKAGE_LABEL[p.status] : "sin pagar"}
                      {p.carrier && <span className="text-muted"> · {CARRIER_LABEL[p.carrier]} {p.tracking_code}</span>}
                    </p>
                  ))}
                </td>
                <td className="px-4 py-3 tabular-nums">{formatPrice(o.total)}</td>
                <td className="px-4 py-3 tabular-nums">{formatPrice(o.commission)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminOrders() {
  return (
    <RequireRole roles={["admin"]}>
      <Orders />
    </RequireRole>
  );
}
