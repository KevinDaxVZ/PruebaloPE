"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import { Field, Notice, SubmitButton } from "@/components/auth/form-ui";
import { track } from "@/lib/analytics";
import { ApiError, post, type User } from "@/lib/api";

export function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const { setUser } = useSession();
  const [error, setError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    setPending(true);
    setError(null);
    setUnverifiedEmail(null);
    try {
      const user = await post<User>("/auth/login", { email, password: form.get("password") });
      setUser(user);
      track("login");
      const home = user.role === "admin" ? "/admin/socios" : "/cuenta";
      router.push(next?.startsWith("/") && !next.startsWith("//") ? next : home);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sin conexión con el servidor.");
      if (err instanceof ApiError && err.status === 403 && err.message.includes("Confirma")) setUnverifiedEmail(email);
    } finally {
      setPending(false);
    }
  }

  async function resend() {
    if (!unverifiedEmail) return;
    const r = await post<{ detail: string }>("/auth/resend-verification", { email: unverifiedEmail }).catch(() => null);
    setInfo(r?.detail ?? "No pudimos reenviar el correo.");
    setError(null);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {error && (
        <Notice kind="error">
          {error}{" "}
          {unverifiedEmail && (
            <button type="button" onClick={resend} className="font-bold underline">
              Reenviar correo
            </button>
          )}
        </Notice>
      )}
      {info && <Notice kind="ok">{info}</Notice>}
      <Field label="Correo" name="email" type="email" autoComplete="email" required />
      <Field label="Contraseña" name="password" type="password" autoComplete="current-password" required />
      <div className="text-right text-sm">
        <Link href="/recuperar-clave" className="font-semibold text-muted hover:text-ink hover:underline">
          ¿Olvidaste tu contraseña?
        </Link>
      </div>
      <SubmitButton pending={pending}>Ingresar</SubmitButton>
      <p className="text-center text-sm text-muted">
        ¿No tienes cuenta?{" "}
        <Link href="/registro" className="font-bold text-ink hover:underline">Regístrate</Link>
      </p>
    </form>
  );
}
