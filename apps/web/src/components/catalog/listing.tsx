import Link from "next/link";
import { notFound } from "next/navigation";
import { getProducts, type ListParams } from "@/lib/catalog";
import { Filters, SortSelect } from "./filters";
import { ProductCard } from "./product-card";

function pageHref(params: ListParams, page: number) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (k === "page") continue;
    for (const item of Array.isArray(v) ? v : v ? [v] : []) qs.append(k, item);
  }
  if (page > 1) qs.set("page", String(page));
  const s = qs.toString();
  return s ? `?${s}` : "?";
}

export async function Listing({ params, title, intro, heading = "h1" }: {
  params: ListParams; title?: string; intro?: string; heading?: "h1" | "h2";
}) {
  const Heading = heading;
  const data = await getProducts(params);
  if (!data) notFound();
  const query = { ...params };
  delete query.category;
  delete query.store; // va en la ruta (/tienda/slug)

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      {data.category && (
        <nav aria-label="Ruta" className="text-sm text-muted">
          <Link href="/" className="hover:underline">Inicio</Link> / <span className="text-ink">{data.category.name}</span>
        </nav>
      )}
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <Heading className={`font-display font-extrabold tracking-tight ${heading === "h1" ? "text-4xl" : "text-2xl"}`}>
          {title ?? data.category?.name ?? "Productos"}
        </Heading>
        <p className="text-sm text-muted">{data.total} {data.total === 1 ? "producto" : "productos"}</p>
      </div>
      {intro && <p className="mt-2 max-w-3xl text-muted">{intro}</p>}

      {data.subcategories.length > 0 && (
        <ul className="mt-5 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
          {data.subcategories.map((s) => (
            <li key={s.slug}>
              <Link href={`/c/${s.slug}`} className="block whitespace-nowrap rounded-full bg-surface px-4 py-2 text-sm font-semibold ring-1 ring-line hover:ring-ink">
                {s.name}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-[240px_1fr]">
        <div className="flex items-start justify-between gap-3 lg:block">
          <Filters sizes={data.sizes} colors={data.colors} brands={data.brands} adaptive={data.adaptive} total={data.total} />
          <div className="lg:hidden"><SortSelect /></div>
        </div>
        <section aria-label="Productos">
          <div className="mb-4 hidden justify-end lg:flex"><SortSelect /></div>
          {data.items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line p-12 text-center">
              <p className="font-semibold">No hay prendas con esos filtros.</p>
              <p className="mt-1 text-muted">Quita algún filtro para ver más resultados.</p>
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4">
              {data.items.map((p, i) => (
                <li key={p.id}><ProductCard product={p} priority={i < 4} /></li>
              ))}
            </ul>
          )}
          {data.pages > 1 && (
            <nav aria-label="Páginas" className="mt-10 flex justify-center gap-2">
              {Array.from({ length: data.pages }, (_, i) => i + 1).map((n) => (
                <Link key={n} href={pageHref(query, n)} aria-current={n === data.page ? "page" : undefined}
                  className={`grid size-10 place-items-center rounded-full text-sm font-semibold ${n === data.page ? "bg-ink text-white" : "ring-1 ring-line hover:ring-ink"}`}>
                  {n}
                </Link>
              ))}
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}

export function ListingSkeleton() {
  return (
    <div className="mx-auto max-w-7xl animate-pulse px-4 py-8" aria-busy="true">
      <div className="h-10 w-64 rounded-lg bg-line" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[240px_1fr]">
        <div className="hidden h-96 rounded-2xl bg-line/60 lg:block" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[4/5] rounded-2xl bg-line/60" />)}
        </div>
      </div>
    </div>
  );
}
