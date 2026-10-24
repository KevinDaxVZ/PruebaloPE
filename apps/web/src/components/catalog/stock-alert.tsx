"use client";

import { useState } from "react";
import { BellPlus, Check } from "lucide-react";
import { useSession } from "@/components/auth/session-provider";
import { track } from "@/lib/analytics";
import { ApiError, post } from "@/lib/api";

type Option = { id: number; size: string; color_name: string; stock: number };

/** "Avísame cuando vuelva mi talla": pide un correo para una variante agotada. */
export function StockAlert({ slug, variants, preferred, label = "¿Tu talla está agotada? Avísame cuando vuelva" }: {
  slug: string; variants: Option[]; preferred?: number; label?: string;
}) {
  const { user } = useSession();
  const soldOut = variants.filter((v) => v.stock === 0);
  const colors = new Set(soldOut.map((v) => v.color_name)).size;
  const [open, setOpen] = useState(false);
  const [variantId, setVariantId] = useState(preferred ?? soldOut[0]?.id);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "busy" | "ok" | "error"; text?: string }>({ kind: "idle" });
  if (soldOut.length === 0) return null;
  const chosen = soldOut.find((v) => v.id === variantId) ?? soldOut[0];
  const name = (v: Option) => (colors > 1 ? `${v.size} · ${v.color_name}` : v.size);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setState({ kind: "busy" });
    const to = (email || user?.email || "").trim();
    try {
      await post("/stock-alerts", { variant_id: chosen.id, email: to });
      track("stock_alert", { product: slug, label: chosen.size });
      setState({ kind: "ok", text: `Listo: te escribiremos a ${to} cuando vuelva la talla ${chosen.size}.` });
    } catch (err) {
      setState({ kind: "error", text: err instanceof ApiError ? err.message : "No pudimos guardar el aviso." });
    }
  }

  if (state.kind === "ok") {
    return <p role="status" className="flex items-start gap-2 text-sm"><Check size={16} className="mt-0.5 shrink-0 text-emerald-700" /> {state.text}</p>;
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 text-sm font-semibold text-ink underline">
        <BellPlus size={16} /> {label}
      </button>
    );
  }
  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-2xl bg-surface p-4 ring-1 ring-line">
      <p className="text-sm font-bold">Te avisamos por correo cuando vuelva</p>
      <div className="flex flex-wrap gap-2">
        <label className="sr-only" htmlFor={`alert-size-${slug}`}>Talla</label>
        <select id={`alert-size-${slug}`} value={chosen.id} onChange={(e) => setVariantId(Number(e.target.value))}
          className="rounded-lg border border-line bg-surface px-3 py-2 text-sm font-semibold">
          {soldOut.map((v) => <option key={v.id} value={v.id}>Talla {name(v)}</option>)}
        </select>
        <label className="sr-only" htmlFor={`alert-email-${slug}`}>Tu correo</label>
        <input id={`alert-email-${slug}`} type="email" required={!user} value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder={user?.email ?? "tu@correo.com"} autoComplete="email"
          className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm" />
        <button type="submit" disabled={state.kind === "busy"}
          className="rounded-full bg-ink px-4 py-2 text-sm font-bold text-white disabled:opacity-60">Avísame</button>
      </div>
      {state.kind === "error" && <p role="alert" className="text-sm font-semibold text-fucsia-dark">{state.text}</p>}
      <p className="text-xs text-muted">Usamos tu correo solo para este aviso y lo borramos apenas te escribimos.</p>
    </form>
  );
}
