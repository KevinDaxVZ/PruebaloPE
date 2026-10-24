"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Notice } from "@/components/auth/form-ui";
import { ApiError, post } from "@/lib/api";

export function Verify() {
  const token = useSearchParams().get("token");
  const [state, setState] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !token) return; // el token es de un solo uso: evita doble llamada en dev
    started.current = true;
    post("/auth/verify-email", { token })
      .then(() => setState({ kind: "ok", text: "Tu correo quedó confirmado." }))
      .catch((e) => setState({ kind: "error", text: e instanceof ApiError ? e.message : "Sin conexión con el servidor." }));
  }, [token]);

  if (!token) return <Notice kind="error">El enlace no tiene un código de verificación.</Notice>;
  if (!state) return <p className="text-muted">Confirmando tu correo…</p>;
  return (
    <div className="space-y-6">
      <Notice kind={state.kind}>{state.text}</Notice>
      <Link href="/ingresar" className="inline-block rounded-full bg-ink px-7 py-3 font-bold text-white">
        Ir a ingresar
      </Link>
    </div>
  );
}
