"use client";

import { useActiveBody } from "@/lib/avatar/active-body";
import { garmentKind, recommendSize } from "@/lib/avatar/fit";
import type { CardSize } from "@/lib/catalog";

/** "Tu talla: M" sobre la foto de la tarjeta, según el avatar guardado. */
export function MySize({ template, sizes }: { template: string | null; sizes: CardSize[] }) {
  const body = useActiveBody();
  const kind = garmentKind(template);
  if (!body || !kind || kind === "cap" || sizes.length === 0) return null;
  const rec = recommendSize(body, kind, sizes);
  if (!rec) return null;
  const available = (sizes.find((s) => s.size === rec)?.stock ?? 0) > 0;
  return (
    <span className={`absolute bottom-2.5 left-2.5 rounded-full px-2.5 py-1 text-xs font-bold shadow-sm ${
      available ? "bg-emerald-700 text-white" : "bg-surface/95 text-muted ring-1 ring-line"}`}>
      {available ? `Tu talla: ${rec}` : `Tu talla ${rec}: agotada`}
    </span>
  );
}
