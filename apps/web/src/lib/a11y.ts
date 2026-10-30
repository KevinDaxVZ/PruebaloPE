// Modo accesible (RF12–RF14): texto más grande, botones más grandes, contraste alto y menos animación.
// Se guarda en este navegador y se aplica como atributos data-* en <html>; los estilos están en globals.css.
import { useSyncExternalStore } from "react";
import { A11Y_KEY as KEY } from "./a11y-script";

export type TextSize = "normal" | "grande" | "muy-grande";
export type A11yPrefs = { text: TextSize; bigControls: boolean; highContrast: boolean; reduceMotion: boolean };

const EVENT = "pruebatelo:a11y-change";
export const DEFAULT_A11Y: A11yPrefs = { text: "normal", bigControls: false, highContrast: false, reduceMotion: false };

let cachedRaw: string | null = null;
let cached: A11yPrefs = DEFAULT_A11Y;

export function getA11y(): A11yPrefs {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // almacenamiento bloqueado: valores por defecto
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cached = raw ? { ...DEFAULT_A11Y, ...(JSON.parse(raw) as Partial<A11yPrefs>) } : DEFAULT_A11Y;
    } catch {
      cached = DEFAULT_A11Y;
    }
  }
  return cached;
}

/** Mismos atributos que pone A11Y_SCRIPT antes de pintar. */
function apply(p: A11yPrefs) {
  const d = document.documentElement.dataset;
  if (p.text === "normal") delete d.texto;
  else d.texto = p.text;
  if (p.bigControls) d.controles = "grandes";
  else delete d.controles;
  if (p.highContrast) d.contraste = "alto";
  else delete d.contraste;
  if (p.reduceMotion) d.movimiento = "reducido";
  else delete d.movimiento;
}

export function setA11y(patch: Partial<A11yPrefs>) {
  const next = { ...getA11y(), ...patch };
  try {
    if (JSON.stringify(next) === JSON.stringify(DEFAULT_A11Y)) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // almacenamiento lleno o bloqueado: se aplica solo en esta visita
  }
  apply(next);
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  const sync = () => {
    apply(getA11y());
    onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", sync); // otra pestaña
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", sync);
  };
}

export const useA11y = (): A11yPrefs => useSyncExternalStore(subscribe, getA11y, () => DEFAULT_A11Y);

export function openA11yPanel() {
  window.dispatchEvent(new Event("pruebatelo:a11y-open"));
}
