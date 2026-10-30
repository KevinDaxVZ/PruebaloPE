// Analítica: eventos propios (POST /api/events, en lote) + Google Analytics 4 y Microsoft Clarity
// solo si el visitante acepta las cookies de analítica (Ley 29733).
//
// Sin consentimiento solo se envía qué pasó y dónde (página, producto, origen): nada que identifique
// al visitante. Con consentimiento se agrega un identificador aleatorio de visitante y de sesión.

export type Consent = "all" | "essential";

export type EventName =
  | "page_view" | "product_view" | "search" | "tryon_open" | "tryon_add" | "size_advice"
  | "add_to_cart" | "begin_checkout" | "purchase" | "signup" | "login"
  | "closet_add" | "share_outfit" | "stock_alert";

type EventData = { label?: string; product?: string };

export const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? "";
export const CLARITY_ID = process.env.NEXT_PUBLIC_CLARITY_ID ?? "";

const COOKIE = "pruebatelo_consent";
const VISITOR_KEY = "pruebatelo.vid";
const SESSION_KEY = "pruebatelo.sid";

// ---------------------------------------------------------------------------------------------
// Consentimiento

export function getConsent(): Consent | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/(?:^|; )pruebatelo_consent=(all|essential)/);
  return (m?.[1] as Consent) ?? null;
}

export function setConsent(c: Consent) {
  document.cookie = `${COOKIE}=${c}; Max-Age=${60 * 60 * 24 * 365}; Path=/; SameSite=Lax`;
  if (c === "essential") forgetVisitor();
  window.dispatchEvent(new CustomEvent("pruebatelo:consent", { detail: c }));
}

/** Abre el aviso de cookies para cambiar la elección (enlace del pie de página). */
export function openConsentSettings() {
  window.dispatchEvent(new Event("pruebatelo:consent-open"));
}

/** Al retirar el consentimiento: se borran identificadores propios y cookies de GA / Clarity. */
function forgetVisitor() {
  try {
    localStorage.removeItem(VISITOR_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // almacenamiento bloqueado: no hay nada que borrar
  }
  const host = location.hostname.split(".").slice(-2).join(".");
  for (const name of document.cookie.split("; ").map((c) => c.split("=")[0])) {
    if (/^(_ga|_gid|_gat|_clck|_clsk|CLID|MUID)/.test(name)) {
      for (const domain of ["", `; Domain=.${host}`, `; Domain=${location.hostname}`]) {
        document.cookie = `${name}=; Max-Age=0; Path=/${domain}`;
      }
    }
  }
  if (GA_ID) (window as unknown as Record<string, boolean>)[`ga-disable-${GA_ID}`] = true;
}

// ---------------------------------------------------------------------------------------------
// Identificadores (solo con consentimiento)

function stored(storage: () => Storage, key: string): string | undefined {
  try {
    const s = storage();
    let id = s.getItem(key);
    if (!id) {
      id = crypto.randomUUID();
      s.setItem(key, id);
    }
    return id;
  } catch {
    return undefined;
  }
}

// Origen de la visita: se toma una vez, al entrar al sitio
let attribution: Record<string, string> | null = null;
function origin() {
  if (!attribution) {
    const p = new URLSearchParams(location.search);
    attribution = {};
    for (const k of ["utm_source", "utm_medium", "utm_campaign"]) {
      const v = p.get(k);
      if (v) attribution[k] = v.slice(0, k === "utm_medium" ? 40 : 80);
    }
    if (document.referrer) attribution.referrer = document.referrer.slice(0, 500);
  }
  return attribution;
}

// ---------------------------------------------------------------------------------------------
// Envío

type Queued = { name: EventName; path: string } & EventData;
const queue: Queued[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let listening = false;

function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!queue.length) return;
  const consent = getConsent() === "all";
  const body = JSON.stringify({
    events: queue.splice(0, 25),
    consent,
    ...(consent ? { visitor_id: stored(() => localStorage, VISITOR_KEY), session_id: stored(() => sessionStorage, SESSION_KEY) } : {}),
    ...origin(),
  });
  const blob = new Blob([body], { type: "application/json" });
  if (!navigator.sendBeacon?.("/api/events", blob)) {
    fetch("/api/events", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => null);
  }
  if (queue.length) flush();
}

declare global {
  interface Window { gtag?: (...args: unknown[]) => void }
}

/** Equivalentes en GA4 (eventos recomendados de comercio electrónico donde existen). */
function toGoogle(name: EventName, d: EventData) {
  const item = d.product ? { items: [{ item_id: d.product, item_variant: d.label }] } : {};
  switch (name) {
    case "product_view": return ["view_item", item] as const;
    case "search": return ["search", { search_term: d.label }] as const;
    case "tryon_add": return ["try_on", { ...item, size: d.label }] as const;
    case "tryon_open": return ["try_on_open", {}] as const;
    case "add_to_cart": return ["add_to_cart", item] as const;
    case "closet_add": return ["add_to_wishlist", item] as const;
    case "share_outfit": return ["share", { method: d.label, content_type: "outfit" }] as const;
    case "begin_checkout": return ["begin_checkout", item] as const;
    case "signup": return ["sign_up", {}] as const;
    case "login": return ["login", {}] as const;
    default: return null; // page_view: GA4 ya lo mide solo (cambios de historial)
  }
}

export function track(name: EventName, data: EventData = {}) {
  if (typeof window === "undefined") return;
  queue.push({ name, path: location.pathname.slice(0, 300), ...data });
  if (!listening) {
    listening = true;
    addEventListener("pagehide", flush);
    addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flush());
  }
  if (queue.length >= 20) flush();
  else timer ??= setTimeout(flush, 1500);

  const g = toGoogle(name, data);
  if (g && window.gtag && getConsent() === "all") window.gtag("event", g[0], g[1]);
}
