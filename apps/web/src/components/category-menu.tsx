"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Accessibility, ChevronRight, Menu, X } from "lucide-react";
import { openA11yPanel } from "@/lib/a11y";
import type { Category } from "@/lib/api";

export function CategoryMenu({ categories }: { categories: Category[] }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const current = categories[active];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold hover:bg-white/10"
      >
        {open ? <X size={20} /> : <Menu size={20} />}
        <span className="hidden sm:inline">Categorías</span>
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-3 flex w-[min(92vw,720px)] overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-xl">
          {categories.length === 0 ? (
            <p className="p-6 text-sm text-muted">Las categorías no están disponibles en este momento.</p>
          ) : (
            <>
              <ul className="w-56 shrink-0 border-r border-line bg-paper py-2">
                {categories.map((c, i) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setActive(i)}
                      onFocus={() => setActive(i)}
                      onClick={() => setActive(i)}
                      className={`flex w-full items-center justify-between px-5 py-3 text-left text-[15px] ${
                        i === active ? "bg-surface font-bold text-fucsia" : "hover:bg-surface"
                      }`}
                    >
                      {c.name}
                      <ChevronRight size={16} />
                    </button>
                  </li>
                ))}
                {/* en celular el botón del encabezado no entra: el panel se abre desde aquí */}
                <li className="mt-2 border-t border-line pt-2 sm:hidden">
                  <button type="button" onClick={() => { setOpen(false); openA11yPanel(); }}
                    className="flex w-full items-center gap-2 px-5 py-3 text-left text-[15px] hover:bg-surface">
                    <Accessibility size={18} /> Accesibilidad
                  </button>
                </li>
              </ul>
              {current && (
                <div className="flex-1 p-6">
                  <Link
                    href={`/c/${current.slug}`}
                    onClick={() => setOpen(false)}
                    className="font-display text-xl font-bold hover:text-fucsia"
                  >
                    Todo {current.name}
                  </Link>
                  <ul className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
                    {current.children.map((sub) => (
                      <li key={sub.id}>
                        <Link
                          href={`/c/${sub.slug}`}
                          onClick={() => setOpen(false)}
                          className="text-[15px] text-muted hover:text-ink hover:underline"
                        >
                          {sub.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
