"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Field, Notice, SubmitButton } from "@/components/auth/form-ui";
import { track } from "@/lib/analytics";
import { ApiError, post } from "@/lib/api";

export function RegisterForm() {
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [verificationRequired, setVerificationRequired] = useState(true);
  const [pending, setPending] = useState(false);
  const [devOutbox, setDevOutbox] = useState(false);

  useEffect(() => {
    // En desarrollo sin SMTP los correos no salen: ofrece la bandeja local
    if (sentTo) fetch("/api/dev/outbox").then((r) => setDevOutbox(r.ok)).catch(() => null);
  }, [sentTo]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    try {
      const r = await post<{ detail: string }>("/auth/register", {
        full_name: f.get("full_name"),
        email: f.get("email"),
        password: f.get("password"),
        accept_terms: f.get("accept_terms") === "on",
        marketing_opt_in: f.get("marketing_opt_in") === "on",
      });
      setVerificationRequired(!r.detail.includes("Ya puedes ingresar"));
      setSentTo(String(f.get("email")));
      track("signup");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sin conexión con el servidor.");
    } finally {
      setPending(false);
    }
  }

  if (sentTo && !verificationRequired) {
    return (
      <Notice kind="ok">
        Tu cuenta está lista. <Link href="/ingresar" className="font-bold underline">Ingresa</Link> con tu correo y contraseña.
      </Notice>
    );
  }

  if (sentTo) {
    return (
      <Notice kind="ok">
        Te enviamos un enlace a <b>{sentTo}</b>. Ábrelo para confirmar tu correo y luego{" "}
        <Link href="/ingresar" className="font-bold underline">ingresa</Link>.
        {devOutbox && (
          <span className="mt-2 block">
            Modo desarrollo: el correo no sale a internet.{" "}
            <Link href="/dev/correos" className="font-bold underline">Ver la bandeja local</Link>
          </span>
        )}
      </Notice>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {error && <Notice kind="error">{error}</Notice>}
      <Field label="Nombre y apellido" name="full_name" autoComplete="name" required minLength={2} />
      <Field label="Correo" name="email" type="email" autoComplete="email" required />
      <Field
        label="Contraseña"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="Mínimo 8 caracteres, con letras y números."
      />
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="accept_terms" required className="mt-0.5 size-4 accent-fucsia" />
        <span>
          Acepto los <Link href="/legal/terminos" className="font-semibold underline">términos y condiciones</Link> y la{" "}
          <Link href="/legal/privacidad" className="font-semibold underline">política de privacidad</Link>.
        </span>
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="marketing_opt_in" className="mt-0.5 size-4 accent-fucsia" />
        <span>Quiero recibir ofertas y novedades por correo.</span>
      </label>
      <SubmitButton pending={pending}>Crear cuenta</SubmitButton>
      <p className="text-center text-sm text-muted">
        ¿Ya tienes cuenta? <Link href="/ingresar" className="font-bold text-ink hover:underline">Ingresa</Link>
      </p>
    </form>
  );
}
