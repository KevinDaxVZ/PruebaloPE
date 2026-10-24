"use client";

import { useEffect } from "react";
import type { ProductCardData } from "@/lib/catalog";
import { recordView, useRecent } from "@/lib/recent";
import { Rail } from "./rail";

/** La ficha se anota en "Vistos recientemente" al abrirse. */
export function RecordView({ card }: { card: ProductCardData }) {
  useEffect(() => {
    recordView(card);
  }, [card]);
  return null;
}

export function RecentViews({ exclude }: { exclude?: string }) {
  const items = useRecent().filter((p) => p.slug !== exclude);
  return <Rail title="Vistos recientemente" products={items} size="sm" />;
}
