// Lista guardada en este navegador y reactiva entre componentes y pestañas (como la bolsa en cart.ts).
import { useSyncExternalStore } from "react";

export function localList<T>(key: string) {
  const event = `${key}:change`;
  const EMPTY: T[] = [];
  let cachedRaw: string | null = null;
  let cached: T[] = EMPTY;

  function get(): T[] {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(key);
    } catch {
      // almacenamiento bloqueado: lista vacía
    }
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      try {
        cached = raw ? (JSON.parse(raw) as T[]) : EMPTY;
      } catch {
        cached = EMPTY;
      }
    }
    return cached;
  }

  function set(items: T[]) {
    try {
      if (items.length) localStorage.setItem(key, JSON.stringify(items));
      else localStorage.removeItem(key);
    } catch {
      // almacenamiento lleno o bloqueado
    }
    window.dispatchEvent(new Event(event));
  }

  function subscribe(onChange: () => void) {
    window.addEventListener(event, onChange);
    window.addEventListener("storage", onChange); // otra pestaña
    return () => {
      window.removeEventListener(event, onChange);
      window.removeEventListener("storage", onChange);
    };
  }

  /** En el servidor (y antes de hidratar) está vacía. */
  const use = (): T[] => useSyncExternalStore(subscribe, get, () => EMPTY);

  return { get, set, use };
}
