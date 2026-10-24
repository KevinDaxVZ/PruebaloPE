"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { AuthCard, Field, Notice, SubmitButton } from "@/components/auth/form-ui";
import { ApiError, post } from "@/lib/api";

export function ResetForm() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const invite = params.get("invitacion") === "1";
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get("password") !== f.get("confirm")) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await post("/auth/reset-password", { token, password: f.get("password") });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sin conexión con el servidor.");
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthCard
      title={invite ? "Crea tu contraseña de socio" : "Nueva contraseña"}
      intro={invite ? "Con ella entrarás a tu panel para publicar tus prendas." : undefined}
    >
      {done ? (
        <div className="space-y-6">
          <Notice kind="ok">Contraseña guardada.</Notice>
          <Link href="/ingresar" className="inline-block rounded-full bg-ink px-7 py-3 font-bold text-white">
            Ir a ingresar
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-5">
          {error && <Notice kind="error">{error}</Notice>}
          <Field label="Contraseña" name="password" type="password" autoComplete="new-password" required minLength={8}
                 hint="Mínimo 8 caracteres, con letras y números." />
          <Field label="Repite la contraseña" name="confirm" type="password" autoComplete="new-password" required />
          <SubmitButton pending={pending}>Guardar contraseña</SubmitButton>
        </form>
      )}
    </AuthCard>
  );
}
