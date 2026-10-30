import type { GarmentKind } from "@/lib/avatar/fit";

// Moda adaptable: mismas claves que ADAPTIVE_FEATURES en la API (app/models/product.py), en el mismo orden.
export const ADAPTIVE: Record<string, { label: string; hint: string }> = {
  magnetic: { label: "Cierre magnético", hint: "Se abre y cierra sin abotonar." },
  velcro: { label: "Cierre con velcro", hint: "Se ajusta sin cordones ni hebillas." },
  no_buttons: { label: "Sin botones", hint: "Nada que abrochar." },
  side_opening: { label: "Apertura lateral", hint: "Se pone sin pasarla por los pies o la cabeza." },
  one_hand: { label: "Se pone con una mano", hint: "Pensada para vestirse con una sola mano." },
  elastic_waist: { label: "Cintura elástica", hint: "Sin cierre ni botón en la cintura." },
  seated_cut: { label: "Corte para estar sentado", hint: "Más alto atrás y más corto adelante: no se baja al sentarte." },
  no_back_pockets: { label: "Sin bolsillos traseros", hint: "Nada que presione si pasas muchas horas en una silla." },
  flat_seams: { label: "Costuras planas", hint: "Sin roces en la piel." },
  wide_opening: { label: "Abertura amplia", hint: "El pie entra fácil, también con férula u ortesis." },
};

export const adaptiveLabel = (key: string) => ADAPTIVE[key]?.label ?? key;

/**
 * Consejos para quien usa silla de ruedas: cómo cambia la prenda al estar sentado y qué la hace más cómoda.
 * extra: cm de largo que sobran (+) o faltan (−) de pie, si la tabla trae el largo.
 */
export function seatedTips(kind: GarmentKind, adaptive: string[], extra: number | null = null): string[] {
  const has = (k: string) => adaptive.includes(k);
  const tips: string[] = [];
  if (kind === "pants" || kind === "shorts") {
    tips.push(has("seated_cut")
      ? "Tiene corte para estar sentado: más tiro atrás, así no se baja la cintura."
      : "Al sentarte, la cintura de atrás baja: busca tiro alto atrás o corte para estar sentado.");
    if (kind === "pants") tips.push(extra != null && extra > 2
      ? "En la silla la basta sube unos 5 cm: el largo que te sobra ayuda a cubrir el tobillo."
      : "En la silla la basta sube unos 5 cm: si quieres cubrir el tobillo, elige un largo un poco mayor.");
    tips.push(has("no_back_pockets")
      ? "Sin bolsillos traseros: nada que presione al pasar horas en la silla."
      : "Los bolsillos traseros y remaches pueden marcar si pasas muchas horas en la silla.");
  } else if (kind === "skirt" || kind === "dress") {
    tips.push("En la silla, la falda sube unos centímetros: un largo bajo la rodilla cubre mejor.");
  } else if (kind === "top" || kind === "jacket") {
    tips.push(extra != null && extra > 2
      ? "En la silla, el largo de más se junta sobre el regazo: hasta la cadera es lo más cómodo."
      : "En la silla, un largo hasta la cadera es lo más cómodo: no se junta sobre el regazo.");
    if (kind === "jacket") tips.push("Una casaca abierta o corta atrás no se arruga contra el respaldo.");
  } else if (kind === "shoes") {
    tips.push("En la silla, el pie no carga peso: prioriza que entre fácil y no apriete.");
  }
  const easy = ["magnetic", "velcro", "no_buttons", "side_opening", "one_hand", "elastic_waist", "wide_opening"].filter(has);
  if (easy.length) tips.push(`Fácil de poner desde la silla: ${easy.map((k) => ADAPTIVE[k].label.toLowerCase()).join(", ")}.`);
  if (has("flat_seams")) tips.push("Costuras planas: no rozan al pasar horas en la silla.");
  return tips;
}
