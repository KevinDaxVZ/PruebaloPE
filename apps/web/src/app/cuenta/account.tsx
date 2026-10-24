"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, Notice, SubmitButton } from "@/components/auth/form-ui";
import { RequireRole } from "@/components/auth/require-role";
import { useSession } from "@/components/auth/session-provider";
import { ApiError, patch, type User } from "@/lib/api";

const ROLE_LABEL = { admin: "Administrador", partner: "Socio", customer: "Cliente" } as const;

function Profile() {
  const { user, setUser, logout } = useSession();
  const router = useRouter();
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, setPending] = useState(false);
  if (!user) return null;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setPending(true);
    try {
      const u = await patch<User>("/users/me", {
        full_name: f.get("full_name"),
        phone: f.get("phone") || null,
        marketing_opt_in: f.get("marketing_opt_in") === "on",
      });
      setUser(u);
      setMsg({ kind: "ok", text: "Datos guardados." });
    } catch (err) {
      setMsg({ kind: "error", text: err instanceof ApiError ? err.message : "Sin conexión con el servidor." });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-extrabold tracking-tight">Mi cuenta</h1>
          <p className="mt-1 text-muted">{user.email} · {ROLE_LABEL[user.role]}</p>
        </div>
        <button
          type="button"
          onClick={async () => { await logout(); router.push("/"); }}
          className="rounded-full px-5 py-2 text-sm font-semibold ring-1 ring-line hover:ring-ink"
        >
          Cerrar sesión
        </button>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Link href="/cuenta/pedidos" className="block rounded-2xl bg-surface p-5 font-semibold ring-1 ring-line hover:ring-ink">
          Mis pedidos
        </Link>
        {user.role === "partner" && (
          <Link href="/socio/pedidos" className="block rounded-2xl bg-ink p-5 font-semibold text-white">
            Pedidos de mi tienda
          </Link>
        )}
      </div>

      {user.role === "admin" && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Link href="/admin/pedidos" className="block rounded-2xl bg-ink p-5 font-semibold text-white">
            Pedidos y comisiones
          </Link>
          <Link href="/admin/socios" className="block rounded-2xl bg-ink p-5 font-semibold text-white">
            Administrar socios
          </Link>
          <Link href="/admin/analitica" className="block rounded-2xl bg-ink p-5 font-semibold text-white">
            Ver analítica de visitas
          </Link>
        </div>
      )}

      <form onSubmit={onSubmit} className="mt-8 space-y-5 rounded-2xl bg-surface p-6 ring-1 ring-line">
        <h2 className="font-display text-xl font-bold">Datos personales</h2>
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
        <Field label="Nombre y apellido" name="full_name" defaultValue={user.full_name} required minLength={2} />
        <Field label="Celular" name="phone" type="tel" defaultValue={user.phone ?? ""} autoComplete="tel" />
        <fieldset>
          <legend className="text-sm font-semibold">Correos</legend>
          <label className="mt-2 flex items-start gap-3 text-sm">
            <input type="checkbox" name="marketing_opt_in" defaultChecked={user.marketing_opt_in} className="mt-0.5 size-4 accent-fucsia" />
            <span>Recibir ofertas y novedades. Los correos de tus pedidos te llegan siempre.</span>
          </label>
        </fieldset>
        <div className="max-w-48">
          <SubmitButton pending={pending}>Guardar cambios</SubmitButton>
        </div>
      </form>
    </div>
  );
}

export function Account() {
  return (
    <RequireRole>
      <Profile />
    </RequireRole>
  );
}
