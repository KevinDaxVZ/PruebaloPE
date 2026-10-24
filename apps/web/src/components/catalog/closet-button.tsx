"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { Hanger } from "@/components/icons/hanger";
import { track } from "@/lib/analytics";
import { toggleCloset, useCloset, type ClosetItem } from "@/lib/closet";

function onToggle(item: ClosetItem) {
  if (toggleCloset(item)) track("closet_add", { product: item.slug });
}

/** Gancho sobre la foto de la tarjeta (va fuera del <Link> de la tarjeta, encima). */
export function ClosetIconButton({ item }: { item: ClosetItem }) {
  const inCloset = useCloset().some((x) => x.slug === item.slug);
  const label = inCloset ? `Quitar ${item.name} de mi probador` : `Llevar ${item.name} al probador`;
  return (
    <button type="button" aria-pressed={inCloset} aria-label={label} title={inCloset ? "En tu probador" : "Llevar al probador"}
      onClick={() => onToggle(item)}
      className={`absolute right-2.5 top-2.5 z-10 grid size-10 place-items-center rounded-full shadow-sm ring-1 transition-colors ${
        inCloset ? "bg-ink text-white ring-ink" : "bg-surface/95 text-ink ring-line hover:ring-ink"}`}>
      <Hanger size={21} />
      {inCloset && (
        <span className="absolute -bottom-0.5 -right-0.5 grid size-4 place-items-center rounded-full bg-fucsia text-white ring-2 ring-surface">
          <Check size={10} strokeWidth={3} />
        </span>
      )}
    </button>
  );
}

/** Versión de la ficha: botón completo + acceso al probador. */
export function ClosetButton({ item }: { item: ClosetItem }) {
  const closet = useCloset();
  const inCloset = closet.some((x) => x.slug === item.slug);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <button type="button" aria-pressed={inCloset} onClick={() => onToggle(item)}
        className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ring-1 ${
          inCloset ? "bg-ink text-white ring-ink" : "ring-line hover:ring-ink"}`}>
        <Hanger size={18} /> {inCloset ? "En tu probador" : "Llevar al probador"}
      </button>
      <span className="text-sm text-muted">
        {inCloset
          ? <>Tienes {closet.length} {closet.length === 1 ? "prenda" : "prendas"} para probarte. <Link href="/probador" className="font-semibold text-ink underline">Ir al probador</Link></>
          : "Júntala con otras y pruébatelas todas juntas."}
      </span>
    </div>
  );
}
