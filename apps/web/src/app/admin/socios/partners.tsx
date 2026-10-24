"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Field, Notice, SubmitButton } from "@/components/auth/form-ui";
import { RequireRole } from "@/components/auth/require-role";
import { api, ApiError, patch, post, type User } from "@/lib/api";

type Partner = {
  id: number;
  business_name: string;
  ruc: string | null;
  slug: string;
  commission_rate: string;
  status: "active" | "suspended";
  user: User;
};

function PartnersAdmin() {
  const [partners, setPartners] = useState<Partner[] | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  const load = useCallback(() => api<Partner[]>("/admin/partners").then(setPartners).catch(() => setPartners([])), []);
  useEffect(() => { load(); }, [load]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setPending(true);
    try {
      const p = await post<Partner>("/admin/partners", {
        business_name: f.get("business_name"),
        ruc: f.get("ruc") || null,
        full_name: f.get("full_name"),
        email: f.get("email"),
        commission_rate: f.get("commission_rate"),
      });
      setMsg({ kind: "ok", text: `${p.business_name} fue agregado. Le enviamos un correo a ${p.user.email} para crear su contraseña.` });
      form.reset();
      load();
    } catch (err) {
      setMsg({ kind: "error", text: err instanceof ApiError ? err.message : "Sin conexión con el servidor." });
    } finally {
      setPending(false);
    }
  }

  async function toggle(p: Partner) {
    const status = p.status === "active" ? "suspended" : "active";
    await patch(`/admin/partners/${p.id}`, { status }).catch(() => null);
    load();
  }

  return (
    <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 lg:grid-cols-[380px_1fr]">
      <section>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">Socios</h1>
        <Link href="/admin/analitica" className="mt-1 inline-block text-sm font-semibold text-fucsia hover:underline">
          Ver analítica de visitas
        </Link>
        <form onSubmit={onSubmit} className="mt-6 space-y-4 rounded-2xl bg-surface p-6 ring-1 ring-line">
          <h2 className="font-bold">Agregar socio</h2>
          {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
          <Field label="Marca o razón social" name="business_name" required minLength={2} />
          <Field label="RUC" name="ruc" inputMode="numeric" pattern="(10|15|17|20)\d{9}" hint="Opcional. 11 dígitos." />
          <Field label="Nombre del contacto" name="full_name" required minLength={2} />
          <Field label="Correo del contacto" name="email" type="email" required />
          <Field label="Comisión (%)" name="commission_rate" type="number" step="0.5" min="0" max="100" defaultValue="15" required />
          <SubmitButton pending={pending}>Agregar socio</SubmitButton>
        </form>
      </section>

      <section aria-label="Lista de socios" className="overflow-x-auto">
        {partners === null ? (
          <p className="text-muted">Cargando socios…</p>
        ) : partners.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-10 text-center text-muted">
            Aún no tienes socios. Agrega el primero con el formulario.
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="py-3 pr-4 font-semibold">Socio</th>
                <th className="py-3 pr-4 font-semibold">Contacto</th>
                <th className="py-3 pr-4 font-semibold">Comisión</th>
                <th className="py-3 pr-4 font-semibold">Estado</th>
                <th className="py-3" />
              </tr>
            </thead>
            <tbody>
              {partners.map((p) => (
                <tr key={p.id} className="border-b border-line">
                  <td className="py-3 pr-4">
                    <p className="font-semibold">{p.business_name}</p>
                    <p className="text-xs text-muted">{p.ruc ?? "Sin RUC"}</p>
                  </td>
                  <td className="py-3 pr-4">
                    <p>{p.user.full_name}</p>
                    <p className="text-xs text-muted">{p.user.email}{p.user.email_verified ? "" : " (sin contraseña aún)"}</p>
                  </td>
                  <td className="py-3 pr-4 tabular-nums">{Number(p.commission_rate)}%</td>
                  <td className="py-3 pr-4">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${p.status === "active" ? "bg-emerald-50 text-emerald-800" : "bg-zinc-100 text-zinc-600"}`}>
                      {p.status === "active" ? "Activo" : "Suspendido"}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <button type="button" onClick={() => toggle(p)} className="text-sm font-semibold text-muted hover:text-ink hover:underline">
                      {p.status === "active" ? "Suspender" : "Reactivar"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

export function Partners() {
  return (
    <RequireRole roles={["admin"]}>
      <PartnersAdmin />
    </RequireRole>
  );
}
