"use client";

import Image from "next/image";
import { useState } from "react";
import type { ProductImage } from "@/lib/catalog";

const VIEW_LABEL: Record<ProductImage["view"], string> = {
  front: "Frente", back: "Espalda", side: "Perfil", detail: "Detalle", model: "Puesta",
};

export function Gallery({ images }: { images: ProductImage[] }) {
  const [i, setI] = useState(0);
  const current = images[i];
  if (!current) return <div className="aspect-[4/5] rounded-3xl bg-surface ring-1 ring-line" />;

  return (
    <div className="flex flex-col-reverse gap-3 md:flex-row">
      {images.length > 1 && (
        <ul className="flex gap-2 md:flex-col">
          {images.map((img, n) => (
            <li key={img.url}>
              <button type="button" onClick={() => setI(n)} aria-label={VIEW_LABEL[img.view]} aria-pressed={n === i}
                className={`relative block size-20 overflow-hidden rounded-xl bg-surface ring-2 ${n === i ? "ring-ink" : "ring-line"}`}>
                <Image src={img.url} alt="" fill sizes="80px" className="object-contain p-1" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="relative aspect-[4/5] flex-1 overflow-hidden rounded-3xl bg-surface ring-1 ring-line">
        <Image src={current.url} alt={current.alt} fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="object-contain p-6" />
        {images.length > 1 && (
          <span className="absolute bottom-4 left-4 rounded-full bg-ink/80 px-3 py-1 text-xs font-semibold text-white">{VIEW_LABEL[current.view]}</span>
        )}
      </div>
    </div>
  );
}
