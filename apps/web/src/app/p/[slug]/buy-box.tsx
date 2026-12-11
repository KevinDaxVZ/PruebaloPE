"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Check, Shirt } from "lucide-react";
import { describeFit, evaluateFit, garmentKind, prefNote, recommendSize, type FitResult } from "@/lib/avatar/fit";
import { SpeakButton, spokenPrice } from "@/components/speak-button";
import { useSession } from "@/components/auth/session-provider";
import { activeProfileId, loadProfiles, type Profile } from "@/lib/avatar/store";
import { ClosetButton } from "@/components/catalog/closet-button";
import { StockAlert } from "@/components/catalog/stock-alert";
import { addToCart } from "@/lib/cart";
import type { Variant } from "@/lib/catalog";

const LABELS: Record<string, string> = {
  pecho: "Pecho", largo: "Largo", hombros: "Hombros", busto: "Busto", cintura: "Cintura", cadera: "Cadera",
  tiro: "Tiro", largo_pie: "Largo del pie", contorno_cabeza_min: "Cabeza mín.", contorno_cabeza_max: "Cabeza máx.",
};

type Item = { name: string; brand: string; store: string; price: string; image: string | null };

export function BuyBox({ slug, variants, template, item }: {
  slug: string; variants: Variant[]; template: string | null; item: Item;
}) {
  const colors = useMemo(() => [...new Map(variants.map((v) => [v.color_name, v.color_hex])).entries()], [variants]);
  const [color, setColor] = useState(colors[0]?.[0]);
  const sizes = variants.filter((v) => v.color_name === color);
  const [size, setSize] = useState<string | null>(sizes.length === 1 ? sizes[0].size : null);
  const selected = sizes.find((v) => v.size === size);
  const [added, setAdded] = useState<number | null>(null); // variante recién agregada
  const measureKeys = Object.keys(sizes[0]?.measurements ?? {});

  // Si el cliente ya armó su avatar, le recomendamos la talla; con varios perfiles (p. ej. para regalar), para cada uno
  const { user, loading } = useSession();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profileId, setProfileId] = useState<string | null>(null);
  useEffect(() => {
    if (loading) return;
    let alive = true;
    loadProfiles(!!user).then((list) => {
      if (!alive) return;
      setProfiles(list);
      setProfileId((list.find((p) => p.id === activeProfileId()) ?? list[0])?.id ?? null);
    }).catch(() => null);
    return () => { alive = false; };
  }, [loading, user]);
  const forProfile = profiles.find((p) => p.id === profileId) ?? null;
  const advice = useMemo((): { size: string; fit: FitResult; note: string | null } | null => {
    const kind = garmentKind(template);
    if (!forProfile || !kind) return null;
    const rec = recommendSize(forProfile.body, kind, variants);
    const v = variants.find((x) => x.size === rec);
    return rec && v ? { size: rec, fit: evaluateFit(forProfile.body, kind, v.measurements), note: prefNote(forProfile.body, kind) } : null;
  }, [forProfile, template, variants]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-bold">Color: <span className="font-normal">{color}</span></p>
        <div className="mt-2 flex gap-2">
          {colors.map(([name, hex]) => (
            <button key={name} type="button" aria-label={name} aria-pressed={name === color}
              onClick={() => { setColor(name); setSize(null); }}
              className={`size-9 rounded-full ring-2 ring-offset-2 ${name === color ? "ring-ink" : "ring-transparent"}`}
              style={{ background: name === "Multicolor" ? "conic-gradient(#d6246e,#f2b705,#3f7d4e,#2f4a7a,#d6246e)" : hex }} />
          ))}
        </div>
      </div>

      <div>
        <p className="text-sm font-bold">Talla{size && <>: <span className="font-normal">{size}</span></>}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {sizes.map((v) => (
            <button key={v.id} type="button" disabled={v.stock === 0} aria-pressed={v.size === size}
              onClick={() => setSize(v.size)}
              className={`min-w-12 rounded-lg px-3 py-2.5 text-sm font-semibold ring-1 disabled:cursor-not-allowed disabled:text-muted disabled:line-through disabled:ring-line ${
                v.size === size ? "bg-ink text-white ring-ink" : "ring-line hover:ring-ink"}`}>
              {v.size}
            </button>
          ))}
        </div>
        {profiles.length > 1 && (
          <label className="mt-3 flex items-center gap-2 text-sm">
            Talla recomendada para
            <select value={profileId ?? ""} onChange={(e) => setProfileId(e.target.value)}
              className="rounded-lg border border-line bg-surface px-2 py-1 font-semibold">
              {profiles.map((p) => <option key={p.id} value={p.id!}>{p.name}</option>)}
            </select>
          </label>
        )}
        {advice && forProfile && (
          <p className="mt-2 text-sm">
            {profiles.length > 1 && forProfile.name !== "Yo"
              ? <>Para el avatar de {forProfile.name}, la talla es</>
              : <>Según tu avatar, tu talla es</>}{" "}
            <b>{advice.size}</b> ({advice.fit.label.toLowerCase()}{advice.note && `, ${advice.note}`}).{" "}
            {!sizes.some((v) => v.size === advice.size && v.stock > 0)
              ? <span className="font-semibold">Esa talla está agotada en este color.</span>
              : size !== advice.size && (
                <button type="button" className="font-semibold text-fucsia underline" onClick={() => setSize(advice.size)}>Elegirla</button>
              )}
          </p>
        )}
        <div className="mt-2">
          <SpeakButton text={`${item.name}. ${spokenPrice(item.price)}.${advice
            ? ` Según tu avatar, tu talla es ${advice.size}${advice.note ? `, ${advice.note}` : ""}. ${describeFit(advice.fit)}`
            : " Crea tu avatar en el probador para saber qué talla pedir."}`} />
        </div>
        <p className="mt-2 h-5 text-sm text-muted">
          {selected ? (selected.stock <= 3 ? `¡Quedan solo ${selected.stock}!` : `${selected.stock} disponibles`) : "Elige tu talla"}
        </p>
        <div className="mt-2">
          <StockAlert slug={slug} variants={variants}
            preferred={advice ? sizes.find((v) => v.size === advice.size && v.stock === 0)?.id : undefined} />
        </div>
      </div>

      <div className="space-y-3">
        <Link href={`/probador?probar=${encodeURIComponent(slug)}${size ? `&talla=${encodeURIComponent(size)}` : ""}`} className="flex w-full items-center justify-center gap-2 rounded-full bg-fucsia py-3.5 font-bold text-white hover:bg-fucsia-dark">
          <Shirt size={20} /> Pruébatelo en tu avatar
        </Link>
        {template && <ClosetButton item={{ slug, name: item.name, image: item.image, template }} />}
        <button type="button" disabled={!selected || selected.stock === 0}
          onClick={() => {
            if (!selected) return;
            addToCart({ variantId: selected.id, slug, name: item.name, brand: item.brand, size: selected.size,
              color: selected.color_name, price: item.price, image: item.image, stock: selected.stock, store: item.store });
            setAdded(selected.id);
          }}
          className="w-full rounded-full py-3.5 font-bold ring-1 ring-ink hover:bg-ink hover:text-white disabled:text-muted disabled:ring-line disabled:hover:bg-transparent">
          {selected ? "Agregar a la bolsa" : "Elige tu talla para agregar"}
        </button>
        {added && added === selected?.id && (
          <p role="status" className="flex items-center justify-center gap-2 text-sm">
            <Check size={16} className="text-emerald-700" /> Agregado a tu bolsa.
            <Link href="/carrito" className="font-semibold text-fucsia underline">Ver bolsa</Link>
          </p>
        )}
      </div>

      {measureKeys.length > 0 && (
        <details className="rounded-2xl bg-surface p-4 ring-1 ring-line">
          <summary className="cursor-pointer font-bold">Tabla de medidas (cm)</summary>
          <table className="mt-3 w-full text-sm tabular-nums">
            <thead className="text-left text-muted">
              <tr><th className="py-1.5 pr-3 font-semibold">Talla</th>{measureKeys.map((k) => <th key={k} className="py-1.5 pr-3 font-semibold">{LABELS[k] ?? k}</th>)}</tr>
            </thead>
            <tbody>
              {sizes.map((v) => (
                <tr key={v.id} className={`border-t border-line ${v.size === size ? "font-bold" : ""}`}>
                  <td className="py-1.5 pr-3">{v.size}</td>
                  {measureKeys.map((k) => <td key={k} className="py-1.5 pr-3">{v.measurements[k]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}
