// Calce de una prenda sobre el cuerpo: compara las medidas de la talla con las del avatar.
import type { Body, FitPref } from "./body";

export type GarmentKind = "top" | "jacket" | "dress" | "pants" | "shorts" | "skirt" | "cap" | "shoes";
export type Sleeve = "none" | "short" | "long";
/** Cómo es la prenda en su foto (lo carga la socia); sin esto se usa lo típico de su tipo. */
export type GarmentStyle = {
  // straps = tirantes finos; tank = tirante ancho; sleeveless = sin mangas, con los hombros cubiertos
  sleeves?: "straps" | "tank" | "sleeveless" | "short" | "long" | null;
  neckline?: "round" | "v" | "collar" | null;
  slit?: boolean;
  fabric?: "satin" | null;
};
export type Slot = "top" | "outer" | "bottom" | "dress" | "shoes" | "cap";

export type Fit = { label: string; tone: "ok" | "warn" | "bad"; ease: number | null };

export function garmentKind(template: string | null | undefined): GarmentKind | null {
  switch (template) {
    case "tshirt":
    case "shirt":
      return "top";
    case "jacket":
      return "jacket";
    case "dress":
    case "pants":
    case "shorts":
    case "skirt":
    case "cap":
    case "shoes":
      return template;
    default:
      return null;
  }
}

export function sleeveFor(template: string | null | undefined, name: string, style?: GarmentStyle | null): Sleeve {
  if (style?.sleeves) return style.sleeves === "short" || style.sleeves === "long" ? style.sleeves : "none";
  if (/^(chompa|polera|blazer|casaca|camisa)/i.test(name)) return "long";
  if (template === "dress") return "none";
  return template === "tshirt" ? "short" : "long";
}

export const SLOT: Record<GarmentKind, Slot> = {
  top: "top", jacket: "outer", dress: "dress", pants: "bottom", shorts: "bottom", skirt: "bottom", cap: "cap", shoes: "shoes",
};

// Holgura ideal (cm) y tolerancia de cada medida de la prenda frente a la del cuerpo.
// La talla tiene que "entrar" en todas; la de peor calce manda en la etiqueta general.
// minEase: holgura mínima para que "entre" (los hombros admiten una costura un poco más adentro del hombro)
type Check = { part: string; garment: string[]; body: keyof Body; target: number; tol: number; weight: number; minEase: number };
const C = (part: string, garment: string[], body: keyof Body, target: number, tol: number, weight = 1, minEase = 0): Check =>
  ({ part, garment, body, target, tol, weight, minEase });

// Las tablas de tallas miden la prenda en plano (contorno = ancho × 2). Holgura de pecho de referencia en
// polos: ~9 cm en corte slim y ~16 cm en corte regular (guías de marcas); usamos 10 ± 8 → "justo" de 6 a 14 cm.
const RULES: Record<Exclude<GarmentKind, "cap">, Check[]> = {
  top: [C("Pecho", ["pecho", "busto"], "chest", 10, 8), C("Hombros", ["hombros"], "shoulder", 2, 4, 0.6, -3),
    C("Abdomen", ["cintura"], "belly", 10, 10, 0.6), C("Cadera", ["cadera"], "hip", 6, 8, 0.6)],
  jacket: [C("Pecho", ["pecho", "busto"], "chest", 16, 8), C("Hombros", ["hombros"], "shoulder", 3, 4, 0.6, -2),
    C("Cadera", ["cadera"], "hip", 10, 10, 0.6)],
  dress: [C("Busto", ["busto", "pecho"], "chest", 6, 6), C("Cintura", ["cintura"], "waist", 4, 5),
    C("Cadera", ["cadera"], "hip", 6, 6)],
  pants: [C("Cintura", ["cintura"], "waist", 2, 4), C("Cadera", ["cadera"], "hip", 6, 6)],
  shorts: [C("Cintura", ["cintura"], "waist", 2, 4), C("Cadera", ["cadera"], "hip", 5, 6)],
  skirt: [C("Cintura", ["cintura"], "waist", 1, 4), C("Cadera", ["cadera"], "hip", 5, 8)],
  shoes: [C("Largo del pie", ["largo_pie"], "foot", 0.8, 0.7)],
};

// Preferencia de calce (estudios de recomendación de talla: la misma medida no pide la misma talla a todos).
// Mueve la holgura ideal, en tolerancias: ajustado → borde inferior de "justo"; holgado → dentro de "holgado".
const PREF_SHIFT: Record<FitPref, number> = { ajustado: -0.5, regular: 0, holgado: 0.75 };
const prefOf = (body: Body, kind: GarmentKind): FitPref =>
  (kind === "shoes" || kind === "cap" ? "regular" : body.fit_pref ?? "regular");

/** Por qué la talla recomendada no es la "regular": se muestra junto a la talla. Null si no aplica. */
export function prefNote(body: Body, kind: GarmentKind): string | null {
  const p = prefOf(body, kind);
  return p === "regular" ? null : `porque te gusta la ropa ${p === "ajustado" ? "ajustada" : "holgada"}`;
}

export type FitDetail = { part: string; label: string; tone: Fit["tone"]; ease: number | null };
export type FitResult = Fit & { details: FitDetail[] };

const RANK = { ok: 0, warn: 1, bad: 2 } as const;

function judge(ease: number, c: Check, kind: GarmentKind, pref: FitPref = "regular"): Omit<FitDetail, "part"> {
  const diff = ease - c.target;
  const fem = kind === "shoes"; // "zapatilla": chica / grande
  if (ease < c.minEase) return { label: fem ? "Te queda chica" : "Te queda chico", tone: "bad", ease };
  // Ajustado es un aviso, salvo para quien pidió la ropa ajustada
  if (diff < -c.tol / 2) return { label: "Ajustado", tone: pref === "ajustado" ? "ok" : "warn", ease };
  if (diff <= c.tol / 2) return { label: "Te queda justo", tone: "ok", ease };
  if (diff <= c.tol * 1.5) return { label: "Holgado", tone: "ok", ease };
  return { label: fem ? "Te queda grande" : "Muy holgado", tone: "warn", ease };
}

/**
 * Altura del punto alto del hombro (HPS: donde la costura del hombro toca el cuello). Desde ahí se mide el
 * largo de polos, camisas, casacas y vestidos en las tablas de tallas.
 */
/** Diferencia entre el largo medido en plano y la caída vertical sobre el cuerpo (cm). */
export const DRAPE = 3;

export const hpsHeight = (body: Body) => body.height * (body.sex === "female" ? 0.82 : 0.83);

/**
 * Diferencia (cm) entre el largo de la talla y el ideal para este cuerpo; null si no aplica.
 * - Polo/camisa/casaca: el largo de tabla se mide en plano desde el HPS y la caída real sobre el cuerpo es
 *   ~3 cm menor; un polo suelto termina más o menos a la altura de la entrepierna.
 * - Pantalón: de la pretina hasta cubrir el tobillo.
 */
function lengthDiff(body: Body, kind: GarmentKind, m: Record<string, number>): number | null {
  if ((kind === "top" || kind === "jacket") && m.largo) return m.largo - (hpsHeight(body) - body.inseam + DRAPE);
  if (kind === "pants" && m.largo) return m.largo - (body.inseam + (m.tiro ?? 26) * 0.75 - 2);
  return null;
}

/** Largo: dónde termina la prenda en este cuerpo (pesa poco en la talla recomendada; se puede hacer basta). */
function lengthDetail(body: Body, kind: GarmentKind, m: Record<string, number>): FitDetail | null {
  const d = lengthDiff(body, kind, m);
  if (kind === "pants" && d != null) {
    if (d > 5) return { part: "Largo", label: `Te sobran ${Math.round(d)} cm (para basta)`, tone: "warn", ease: d };
    if (d < -5) return { part: "Largo", label: `Te queda corto ${Math.round(-d)} cm`, tone: "warn", ease: d };
    return { part: "Largo", label: "Largo justo", tone: "ok", ease: d };
  }
  if (d != null) {
    if (d > 5) return { part: "Largo", label: "Te queda largo", tone: "warn", ease: d };
    if (d < -8) return { part: "Largo", label: "Te queda corto", tone: "warn", ease: d };
    return { part: "Largo", label: "Largo justo", tone: "ok", ease: d };
  }
  if (kind === "dress" && m.largo) {
    const hem = hpsHeight(body) - (m.largo - DRAPE); // altura del ruedo desde el piso
    const knee = body.height * 0.285;
    const label = hem < 2 ? "Arrastra en el piso" : hem < 8 ? "Hasta el tobillo" : hem < knee - 8 ? "Midi (debajo de la rodilla)"
      : hem < knee + 6 ? "A la rodilla" : "Sobre la rodilla";
    return { part: "Largo", label, tone: hem < 2 ? "warn" : "ok", ease: null };
  }
  return null;
}

/** Calce de una talla: cada medida por separado y una etiqueta general (la de peor calce). */
export function evaluateFit(body: Body, kind: GarmentKind, m: Record<string, number>): FitResult {
  if (kind === "cap") {
    const min = m.contorno_cabeza_min, max = m.contorno_cabeza_max;
    if (min == null || max == null) return { label: "Talla única", tone: "ok", ease: null, details: [] };
    const fit: Fit = body.head < min ? { label: "Te queda grande", tone: "warn", ease: min - body.head }
      : body.head > max ? { label: "Te queda chica", tone: "bad", ease: max - body.head }
        : { label: "Te queda bien", tone: "ok", ease: 0 };
    return { ...fit, details: [{ part: "Contorno de cabeza", ...fit }] };
  }
  const details: FitDetail[] = [];
  for (const c of RULES[kind]) {
    const g = c.garment.map((k) => m[k]).find((v) => v != null);
    if (g == null) continue;
    details.push({ part: c.part, ...judge(g - (body[c.body] as number), c, kind, prefOf(body, kind)) });
  }
  if (details.length === 0) return { label: "Sin medidas", tone: "warn", ease: null, details: [] };
  const worst = details.reduce((a, b) => (RANK[b.tone] > RANK[a.tone] ? b : a), details[0]);
  const len = lengthDetail(body, kind, m);
  if (len) details.push(len);
  const ease = details[0].ease;
  // Si algo no calza, la etiqueta dice dónde ("Te queda chico de cintura")
  if (worst.tone !== "ok") {
    const where = details.length > 1 && kind !== "shoes" ? ` de ${worst.part.toLowerCase()}` : "";
    return { label: worst.label + where, tone: worst.tone, ease, details };
  }
  // Calza de ancho pero no de largo: se avisa en la etiqueta general
  if (len?.tone === "warn") {
    const longer = (len.ease ?? 0) > 0 || len.label.startsWith("Arrastra");
    return { label: `Te queda bien de ancho, pero ${longer ? "largo" : "corto"}`, tone: "warn", ease, details };
  }
  return { label: worst.label, tone: worst.tone, ease, details };
}

/** Talla recomendada: la que entra en todas las medidas y más se acerca a la holgura ideal de cada una. */
export function recommendSize<V extends { size: string; measurements: Record<string, number> }>(
  body: Body, kind: GarmentKind, variants: V[],
): string | null {
  if (variants.length === 0) return null;
  if (kind === "cap") return variants[0].size;
  const shift = PREF_SHIFT[prefOf(body, kind)];
  let best: { size: string; score: number } | null = null;
  for (const v of variants) {
    let score = 0, n = 0;
    for (const c of RULES[kind]) {
      const g = c.garment.map((k) => v.measurements[k]).find((x) => x != null);
      if (g == null) continue;
      const ease = g - (body[c.body] as number);
      // Penaliza fuerte las tallas que no entran; si entran, la distancia a la holgura ideal (en tolerancias)
      score += c.weight * (ease < c.minEase ? 100 + (c.minEase - ease) * 10 : Math.abs(ease - c.target - shift * c.tol) / c.tol);
      n++;
    }
    if (!n) continue;
    // Desempate por largo: entre tallas que calzan igual de ancho, la de largo más cercano al ideal
    const d = lengthDiff(body, kind, v.measurements);
    if (d != null) score += 0.3 * Math.max(0, Math.abs(d) - 4) / 8;
    if (!best || score < best.score) best = { size: v.size, score };
  }
  return best?.size ?? null;
}

/** El ajuste en frases para leerlo en voz alta: "Te queda justo. Pecho: te queda justo. Largo: te queda largo." */
export function describeFit(fit: FitResult): string {
  const parts = fit.details.length > 1 ? fit.details.map((d) => `${d.part}: ${d.label.toLowerCase()}`) : [];
  return [fit.label, ...parts].join(". ") + ".";
}
