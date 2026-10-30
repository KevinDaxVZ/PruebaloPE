"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { adaptiveLabel } from "@/lib/adaptive";
import type { Facet } from "@/lib/catalog";

const SORTS = [
  ["new", "Lo más nuevo"],
  ["price_asc", "Menor precio"],
  ["price_desc", "Mayor precio"],
  ["discount", "Mayor descuento"],
] as const;

type Props = { sizes: Facet[]; colors: Facet[]; brands: Facet[]; adaptive: Facet[]; total: number };

export function useListingParams() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function update(change: (p: URLSearchParams) => void) {
    const next = new URLSearchParams(params);
    change(next);
    next.delete("page"); // cualquier filtro nuevo vuelve a la página 1
    startTransition(() => router.push(`${pathname}?${next}`, { scroll: false }));
  }

  function toggle(key: string, value: string) {
    update((p) => {
      const values = p.getAll(key);
      p.delete(key);
      for (const v of values.includes(value) ? values.filter((x) => x !== value) : [...values, value]) p.append(key, v);
    });
  }

  return { params, update, toggle, pending };
}

export function SortSelect() {
  const { params, update } = useListingParams();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="hidden text-muted sm:inline">Ordenar por</span>
      <select
        value={params.get("sort") ?? "new"}
        onChange={(e) => update((p) => p.set("sort", e.target.value))}
        className="rounded-lg border border-line bg-surface px-3 py-2 font-semibold"
      >
        {SORTS.map(([value, label]) => (
          <option key={value} value={value}>{label}</option>
        ))}
      </select>
    </label>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-b border-line py-5">
      <legend className="mb-3 text-sm font-bold">{title}</legend>
      {children}
    </fieldset>
  );
}

export function Filters({ sizes, colors, brands, adaptive, total }: Props) {
  const { params, update, toggle, pending } = useListingParams();
  const [open, setOpen] = useState(false);
  const active = ["sizes", "colors", "brands", "adaptive"].flatMap((k) => params.getAll(k).map((v) => [k, v] as const));
  const hasPrice = params.has("min_price") || params.has("max_price");

  function onPrice(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    update((p) => {
      for (const k of ["min_price", "max_price"]) {
        const v = String(f.get(k) ?? "").trim();
        if (v) p.set(k, v);
        else p.delete(k);
      }
    });
  }

  const panel = (
    <div className={pending ? "opacity-60 transition-opacity" : ""}>
      {(active.length > 0 || hasPrice) && (
        <div className="flex flex-wrap gap-2 border-b border-line pb-4">
          {active.map(([k, v]) => (
            <button key={k + v} type="button" onClick={() => toggle(k, v)}
              className="flex items-center gap-1 rounded-full bg-ink px-3 py-1 text-xs font-semibold text-white">
              {k === "adaptive" ? adaptiveLabel(v) : brands.find((b) => b.value === v)?.label ?? v} <X size={12} />
            </button>
          ))}
          <button type="button" className="text-xs font-semibold text-muted underline"
            onClick={() => update((p) => ["sizes", "colors", "brands", "adaptive", "min_price", "max_price"].forEach((k) => p.delete(k)))}>
            Limpiar filtros
          </button>
        </div>
      )}

      {sizes.length > 0 && (
        <Group title="Talla">
          <div className="flex flex-wrap gap-2">
            {sizes.map((s) => {
              const on = params.getAll("sizes").includes(s.value);
              return (
                <button key={s.value} type="button" aria-pressed={on} onClick={() => toggle("sizes", s.value)}
                  className={`min-w-11 rounded-lg px-3 py-2 text-sm font-semibold ring-1 ${on ? "bg-ink text-white ring-ink" : "ring-line hover:ring-ink"}`}>
                  {s.label}
                </button>
              );
            })}
          </div>
        </Group>
      )}

      {colors.length > 0 && (
        <Group title="Color">
          <ul className="space-y-2">
            {colors.map((c) => (
              <li key={c.value}>
                <label className="flex cursor-pointer items-center gap-3 text-sm">
                  <input type="checkbox" checked={params.getAll("colors").includes(c.value)}
                    onChange={() => toggle("colors", c.value)} className="size-4 accent-fucsia" />
                  <span className="size-4 rounded-full ring-1 ring-black/15"
                    style={{ background: c.value === "Multicolor" ? "conic-gradient(#d6246e,#f2b705,#3f7d4e,#2f4a7a,#d6246e)" : c.hex ?? "" }} />
                  {c.label} <span className="text-muted">({c.count})</span>
                </label>
              </li>
            ))}
          </ul>
        </Group>
      )}

      {adaptive.length > 0 && (
        <Group title="Moda adaptable">
          <ul className="space-y-2">
            {adaptive.map((a) => (
              <li key={a.value}>
                <label className="flex cursor-pointer items-center gap-3 text-sm">
                  <input type="checkbox" checked={params.getAll("adaptive").includes(a.value)}
                    onChange={() => toggle("adaptive", a.value)} className="size-4 accent-fucsia" />
                  {a.label} <span className="text-muted">({a.count})</span>
                </label>
              </li>
            ))}
          </ul>
        </Group>
      )}

      <Group title="Precio">
        <form onSubmit={onPrice} className="flex items-end gap-2" key={`${params.get("min_price")}-${params.get("max_price")}`}>
          <label className="flex-1 text-xs text-muted">Desde S/
            <input name="min_price" type="number" min="0" inputMode="decimal" defaultValue={params.get("min_price") ?? ""}
              className="mt-1 w-full rounded-lg border border-line bg-surface px-2 py-2 text-sm text-ink" />
          </label>
          <label className="flex-1 text-xs text-muted">Hasta S/
            <input name="max_price" type="number" min="0" inputMode="decimal" defaultValue={params.get("max_price") ?? ""}
              className="mt-1 w-full rounded-lg border border-line bg-surface px-2 py-2 text-sm text-ink" />
          </label>
          <button type="submit" className="rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white">Aplicar</button>
        </form>
      </Group>

      {brands.length > 1 && (
        <Group title="Marca">
          <ul className="space-y-2">
            {brands.map((b) => (
              <li key={b.value}>
                <label className="flex cursor-pointer items-center gap-3 text-sm">
                  <input type="checkbox" checked={params.getAll("brands").includes(b.value)}
                    onChange={() => toggle("brands", b.value)} className="size-4 accent-fucsia" />
                  {b.label} <span className="text-muted">({b.count})</span>
                </label>
              </li>
            ))}
          </ul>
        </Group>
      )}
    </div>
  );

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ring-1 ring-line lg:hidden">
        <SlidersHorizontal size={16} /> Filtrar
      </button>
      <aside className="hidden lg:block">{panel}</aside>
      {open && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Filtros">
          <button type="button" aria-label="Cerrar filtros" className="flex-1 bg-black/40" onClick={() => setOpen(false)} />
          <div className="flex w-[min(88vw,360px)] flex-col bg-paper">
            <div className="flex items-center justify-between border-b border-line p-4">
              <p className="font-bold">Filtrar</p>
              <button type="button" onClick={() => setOpen(false)} aria-label="Cerrar"><X /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-4">{panel}</div>
            <div className="border-t border-line p-4">
              <button type="button" onClick={() => setOpen(false)}
                className="w-full rounded-full bg-fucsia py-3 font-bold text-white">
                Ver {total} {total === 1 ? "producto" : "productos"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
