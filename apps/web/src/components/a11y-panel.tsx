"use client";

import { useEffect, useRef } from "react";
import { Accessibility, Keyboard, Volume2, X } from "lucide-react";
import { DEFAULT_A11Y, openA11yPanel, setA11y, useA11y, type TextSize } from "@/lib/a11y";

const SIZES: [TextSize, string][] = [["normal", "Normal"], ["grande", "Grande"], ["muy-grande", "Muy grande"]];

/** Panel "Accesibilidad": se abre desde el encabezado o el pie de página. <dialog> modal: atrapa el foco y Esc lo cierra. */
export function A11yPanel() {
  const ref = useRef<HTMLDialogElement>(null);
  const prefs = useA11y();

  useEffect(() => {
    const open = () => ref.current?.showModal();
    window.addEventListener("pruebatelo:a11y-open", open);
    return () => window.removeEventListener("pruebatelo:a11y-open", open);
  }, []);

  const switches = [
    ["bigControls", "Botones más grandes", "Más fáciles de tocar y seleccionar (mínimo 44 px)."],
    ["highContrast", "Contraste alto", "Textos y bordes más oscuros, enlaces subrayados."],
    ["reduceMotion", "Reducir animaciones", "Quita transiciones y movimientos de la página."],
  ] as const;

  return (
    <dialog ref={ref} aria-labelledby="a11y-title"
      onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}
      className="ml-auto mr-0 h-dvh max-h-none w-[min(92vw,400px)] bg-paper p-0 text-ink backdrop:bg-black/40">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-line p-5">
          <h2 id="a11y-title" className="flex items-center gap-2 font-display text-xl font-extrabold">
            <Accessibility size={24} /> Accesibilidad
          </h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Cerrar accesibilidad"
            className="rounded-full p-2 hover:bg-line"><X /></button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          <p className="text-sm text-muted">Ajusta la tienda a tu manera. Se guarda en este navegador.</p>

          <fieldset>
            <legend className="text-sm font-bold">Tamaño del texto</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {SIZES.map(([id, label], i) => (
                <button key={id} type="button" aria-pressed={prefs.text === id} onClick={() => setA11y({ text: id })}
                  className={`rounded-xl py-3 font-semibold ring-1 ${prefs.text === id ? "bg-ink text-white ring-ink" : "bg-surface ring-line hover:ring-ink"}`}>
                  <span aria-hidden className="block font-display leading-none" style={{ fontSize: `${1 + i * 0.25}rem` }}>A</span>
                  <span className="mt-1 block text-xs">{label}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <ul className="space-y-2">
            {switches.map(([key, label, hint]) => (
              <li key={key}>
                <button type="button" role="switch" aria-checked={prefs[key]} onClick={() => setA11y({ [key]: !prefs[key] })}
                  className="flex w-full items-center gap-4 rounded-xl bg-surface p-4 text-left ring-1 ring-line hover:ring-ink">
                  <span className="flex-1">
                    <span className="block font-semibold">{label}</span>
                    <span className="block text-sm text-muted">{hint}</span>
                  </span>
                  <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${prefs[key] ? "bg-fucsia" : "bg-line"}`}>
                    <span className={`absolute top-1 size-5 rounded-full bg-white shadow transition-all ${prefs[key] ? "left-6" : "left-1"}`} />
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <div className="rounded-xl bg-surface p-4 text-sm ring-1 ring-line">
            <p className="flex items-center gap-2 font-semibold"><Keyboard size={18} /> Con teclado</p>
            <ul className="mt-2 space-y-1 text-muted">
              <li><kbd className="font-semibold text-ink">Tab</kbd> avanza y <kbd className="font-semibold text-ink">Enter</kbd> elige.</li>
              <li><kbd className="font-semibold text-ink">Esc</kbd> cierra ventanas como esta.</li>
              <li>En el probador, las flechas <kbd className="font-semibold text-ink">←</kbd> <kbd className="font-semibold text-ink">→</kbd> giran el avatar.</li>
            </ul>
            <p className="mt-3 flex items-center gap-2 font-semibold"><Volume2 size={18} aria-hidden /> Con voz</p>
            <p className="mt-1 text-muted">En la ficha y en el probador, «Escuchar» lee la talla y cómo te queda.</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-line p-5">
          <button type="button" onClick={() => setA11y(DEFAULT_A11Y)}
            className="rounded-full py-3 font-semibold ring-1 ring-line hover:ring-ink">
            Restablecer
          </button>
          <button type="button" onClick={() => ref.current?.close()}
            className="rounded-full bg-fucsia py-3 font-bold text-white hover:bg-fucsia-dark">
            Listo
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** Botón del encabezado (sobre fondo oscuro). En celular está en el menú de categorías. */
export function A11yButton() {
  return (
    <button type="button" onClick={openA11yPanel} aria-label="Accesibilidad" title="Accesibilidad"
      className="hidden rounded-full p-2 hover:bg-white/10 sm:block">
      <Accessibility size={24} strokeWidth={1.75} />
    </button>
  );
}

/** Enlace del pie de página. */
export function A11yLink() {
  return (
    <button type="button" onClick={openA11yPanel} className="hover:text-ink hover:underline">
      Accesibilidad
    </button>
  );
}
