"use client";

import { useState } from "react";
import { Field, Notice, SubmitButton } from "@/components/auth/form-ui";
import { ApiError, post } from "@/lib/api";

export function ForgotForm() {
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    try {
      const r = await post<{ detail: string }>("/auth/forgot-password", {
        email: new FormData(e.currentTarget).get("email"),
      });
      setMsg({ kind: "ok", text: r.detail });
    } catch (err) {
      setMsg({ kind: "error", text: err instanceof ApiError ? err.message : "Sin conexión con el servidor." });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      <Field label="Correo" name="email" type="email" autoComplete="email" required />
      <SubmitButton pending={pending}>Enviar enlace</SubmitButton>
    </form>
  );
}
