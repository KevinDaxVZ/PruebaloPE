// Medidas corporales del avatar (cm) y estimaciones a partir de altura, peso y contextura.

export type Sex = "female" | "male";
export type HairStyle = "short" | "long" | "bun" | "none";
export type Build = "delgada" | "media" | "robusta";
/** Cómo le gusta que le quede la ropa: mueve la talla recomendada, no las medidas. */
export type FitPref = "ajustado" | "regular" | "holgado";

export type Body = {
  sex: Sex;
  height: number;
  weight: number | null;
  chest: number; // contorno de pecho / busto
  waist: number; // cintura: la parte más angosta del tronco
  belly: number; // abdomen: la parte más saliente de la barriga, a la altura del ombligo
  hip: number;
  shoulder: number; // ancho de hombro a hombro
  inseam: number; // entrepierna: del piso a la ingle
  head: number; // contorno de cabeza
  foot: number; // largo del pie
  skin: string;
  hair_color: string;
  hair_style: HairStyle;
  seated?: boolean; // usa silla de ruedas: el probador lo muestra sentado
  fit_pref?: FitPref; // preferencia de calce para la talla recomendada
};

export const SKIN_TONES = ["#f3d2bd", "#e8b996", "#d9a07a", "#c68863", "#a86b48", "#8a5236", "#6b3f29", "#4a2c1d"];
export const HAIR_COLORS = ["#16110d", "#2b1d16", "#5a3a22", "#8a5a32", "#c49a5a", "#e0c48e", "#9a9a9a", "#a3352a"];

// Cuerpo de referencia (adulto promedio en Perú) a la altura de referencia
const REF = {
  female: { height: 152, chest: 90, waist: 78, hip: 98, shoulder: 37, inseam: 68, head: 54.5, foot: 23 },
  male: { height: 164, chest: 96, waist: 86, hip: 96, shoulder: 42, inseam: 74, head: 56.5, foot: 25.5 },
};

const BUILD: Record<Build, { torso: number; waist: number }> = {
  delgada: { torso: 0.93, waist: 0.9 },
  media: { torso: 1, waist: 1 },
  robusta: { torso: 1.09, waist: 1.15 },
};

// Abdomen / cintura según contextura (en la mujer la cadera ancha hace el abdomen algo mayor que la cintura)
const BELLY: Record<Sex, Record<Build, number>> = {
  female: { delgada: 1.12, media: 1.11, robusta: 1.13 },
  male: { delgada: 0.99, media: 1.03, robusta: 1.1 },
};

const r1 = (n: number) => Math.round(n * 10) / 10;

export function estimateBody(sex: Sex, height: number, weight: number | null, build: Build, look?: Partial<Body>): Body {
  const ref = REF[sex];
  const k = height / ref.height;
  let torso = BUILD[build].torso * Math.sqrt(k);
  let waistF = BUILD[build].waist * Math.sqrt(k);
  if (weight) {
    // Ajuste por índice de masa corporal (IMC 23 = referencia)
    const bmi = weight / (height / 100) ** 2;
    torso = Math.pow(bmi / 23, 0.5) * Math.sqrt(k) * (build === "media" ? 1 : BUILD[build].torso);
    waistF = Math.pow(bmi / 23, 0.85) * Math.sqrt(k) * (build === "media" ? 1 : BUILD[build].waist);
  }
  return {
    sex,
    height,
    weight,
    chest: r1(ref.chest * torso),
    waist: r1(ref.waist * waistF),
    // La barriga crece con el peso y la contextura; en cuerpos delgados es casi igual a la cintura
    belly: r1(ref.waist * waistF * (weight
      ? Math.min(Math.max(1 + (weight / (height / 100) ** 2 - 22) * 0.012, 0.98), 1.2)
      : BELLY[sex][build])),
    hip: r1(ref.hip * torso),
    shoulder: r1(ref.shoulder * k * Math.sqrt(torso)),
    inseam: r1(ref.inseam * k),
    head: r1(ref.head * Math.pow(k, 0.3)),
    foot: r1(ref.foot * k),
    skin: look?.skin ?? SKIN_TONES[3],
    hair_color: look?.hair_color ?? HAIR_COLORS[1],
    hair_style: look?.hair_style ?? (sex === "female" ? "long" : "short"),
    seated: look?.seated ?? false,
    fit_pref: look?.fit_pref ?? "regular",
  };
}

/** Estatura con la que arranca el avatar. */
export const DEFAULT_HEIGHT: Record<Sex, number> = { female: 165, male: 180 };

export const defaultBody = (sex: Sex = "female"): Body => estimateBody(sex, DEFAULT_HEIGHT[sex], null, "media");

/** Cambia la estatura conservando las proporciones del cuerpo (largos ∝ estatura, contornos ∝ √estatura). */
export function withHeight(b: Body, height: number): Body {
  const k = height / b.height;
  const lim = (key: keyof typeof MEASURE_LIMITS, v: number) =>
    r1(Math.min(Math.max(v, MEASURE_LIMITS[key][0]), MEASURE_LIMITS[key][1]));
  return {
    ...b,
    height,
    inseam: lim("inseam", b.inseam * k),
    foot: lim("foot", b.foot * k),
    shoulder: lim("shoulder", b.shoulder * k ** 0.75),
    chest: lim("chest", b.chest * Math.sqrt(k)),
    waist: lim("waist", b.waist * Math.sqrt(k)),
    belly: lim("belly", b.belly * Math.sqrt(k)),
    hip: lim("hip", b.hip * Math.sqrt(k)),
    head: lim("head", b.head * k ** 0.3),
  };
}

export const MEASURE_LIMITS: Record<keyof Pick<Body, "height" | "chest" | "waist" | "belly" | "hip" | "shoulder" | "inseam" | "head" | "foot">, [number, number]> = {
  height: [120, 220],
  chest: [60, 160],
  waist: [50, 160],
  belly: [50, 180],
  hip: [60, 170],
  shoulder: [28, 60],
  inseam: [50, 100],
  head: [48, 64],
  foot: [18, 32],
};
