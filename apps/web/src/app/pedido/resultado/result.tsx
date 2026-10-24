"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CircleCheck, CircleX, Clock } from "lucide-react";
import { Notice } from "@/components/auth/form-ui";
import { RequireRole } from "@/components/auth/require-role";
import { ApiError, post } from "@/lib/api";
import { clearCart } from "@/lib/cart";
import { formatPrice } from "@/lib/format";
import type { Order } from "@/lib/orders";

function Result() {
  const params = useSearchParams();
  const code = params.get("pedido") ?? "";
  // Mercado Pago vuelve con payment_id (o collection_id en integraciones antiguas)
  const paymentId = params.get("payment_id") ?? params.get("collection_id");
  const simulated = params.get("simulado") === "1";
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    if (!code) return;
    post<Order>(`/orders/${code}/confirm`, { payment_id: paymentId && paymentId !== "null" ? paymentId : null })
      .then(setOrder)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Sin conexión con el servidor."));
  }, [code, paymentId]);

  useEffect(() => {
    if (order?.status === "paid") clearCart();
  }, [order?.status]);

  async function simulate() {
    setPaying(true);
    try {
      setOrder(await post<Order>(`/dev/orders/${code}/pay`));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "No se pudo simular el pago.");
    } finally {
      setPaying(false);
    }
  }

  if (error) return <div className="mx-auto max-w-xl px-4 py-16"><Notice kind="error">{error}</Notice></div>;
  if (!order) return <p className="mx-auto max-w-xl px-4 py-16 text-muted">Revisando tu pago…</p>;

  const paid = order.status === "paid";
  const inReview = !paid && ["pending", "in_process", "authorized"].includes(order.payment_status ?? "");
  const canRetry = order.status === "pending_payment" && order.payment_url && !simulated;

  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      {paid ? <CircleCheck size={56} className="mx-auto text-emerald-700" />
        : inReview ? <Clock size={56} className="mx-auto text-azafran" />
        : <CircleX size={56} className="mx-auto text-muted" />}
      <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight">
        {paid ? "¡Pago aprobado!" : inReview ? "Tu pago está en revisión"
          : order.status === "expired" ? "El pedido venció" : simulated ? "Falta el pago" : "El pago no se completó"}
      </h1>
      <p className="mt-3 text-lg text-muted">
        {paid ? <>Pedido {order.code} por {formatPrice(order.total)}. Te enviamos el detalle a tu correo.</>
          : inReview ? "Mercado Pago nos avisará apenas se apruebe. No hace falta que pagues de nuevo."
          : order.status === "expired" ? "Pasó el tiempo para pagar y las prendas volvieron a la tienda."
          : simulated ? "Estás en modo de prueba: todavía no hay credenciales de Mercado Pago."
          : "No se cobró nada. Puedes intentarlo otra vez con otro medio de pago."}
      </p>
      <div className="mt-8 flex flex-col items-center gap-3">
        {simulated && order.status === "pending_payment" && (
          <button type="button" onClick={simulate} disabled={paying}
            className="rounded-full bg-fucsia px-7 py-3 font-bold text-white hover:bg-fucsia-dark disabled:opacity-60">
            {paying ? "Un momento…" : "Simular pago aprobado"}
          </button>
        )}
        {canRetry && (
          <a href={order.payment_url!} className="rounded-full bg-fucsia px-7 py-3 font-bold text-white hover:bg-fucsia-dark">
            Intentar pagar de nuevo
          </a>
        )}
        <Link href={`/cuenta/pedidos/${order.code}`} className="rounded-full px-7 py-3 font-bold ring-1 ring-ink">
          {paid ? "Seguir mi pedido" : "Ver el pedido"}
        </Link>
      </div>
    </div>
  );
}

export function PaymentResult() {
  return (
    <RequireRole>
      <Result />
    </RequireRole>
  );
}
