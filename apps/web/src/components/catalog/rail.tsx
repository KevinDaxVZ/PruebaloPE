import Link from "next/link";
import type { ProductCardData } from "@/lib/catalog";
import { ProductCard } from "./product-card";

/** Fila horizontal de tarjetas (inicio, ficha, tienda). Sin productos no se muestra. */
export function Rail({ title, href, products, size = "lg" }: {
  title: string; href?: string; products: ProductCardData[]; size?: "lg" | "sm";
}) {
  if (products.length === 0) return null;
  return (
    <section aria-label={title} className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className={size === "lg" ? "font-display text-3xl font-bold" : "font-display text-2xl font-bold"}>{title}</h2>
        {href && <Link href={href} className="text-sm font-semibold text-fucsia hover:underline">Ver todo</Link>}
      </div>
      <ul className="mt-5 grid auto-cols-[46%] grid-flow-col gap-4 overflow-x-auto pb-2 [scrollbar-width:thin] sm:auto-cols-[30%] lg:auto-cols-[calc((100%-4rem)/5)]">
        {products.map((p) => <li key={p.id}><ProductCard product={p} /></li>)}
      </ul>
    </section>
  );
}
