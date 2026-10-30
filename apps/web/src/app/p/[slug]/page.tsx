import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Accessibility, Check } from "lucide-react";
import { Suspense } from "react";
import { TrackView } from "@/components/analytics/analytics";
import { Rail } from "@/components/catalog/rail";
import { RecentViews, RecordView } from "@/components/catalog/recent-views";
import { ADAPTIVE } from "@/lib/adaptive";
import { cardFromDetail, getProduct, getRecommendations } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";
import { BuyBox } from "./buy-box";
import { Gallery } from "./gallery";

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const product = await getProduct((await params).slug).catch(() => null);
  if (!product) return { title: "Producto" };
  return {
    title: product.name,
    description: product.description,
    openGraph: { images: product.images[0] ? [product.images[0].url] : [] },
  };
}

async function Product({ params }: PageProps<"/p/[slug]">) {
  const product = await getProduct((await params).slug);
  if (!product) notFound();
  const credits = product.images.filter((i) => i.credit_author && !i.credit_license?.startsWith("Pixabay"));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <TrackView name="product_view" product={product.slug} />
      <RecordView card={cardFromDetail(product)} />
      <nav aria-label="Ruta" className="text-sm text-muted">
        <Link href="/" className="hover:underline">Inicio</Link>
        {product.breadcrumb.map((c) => (
          <span key={c.slug}> / <Link href={`/c/${c.slug}`} className="hover:underline">{c.name}</Link></span>
        ))}
      </nav>
      <div className="mt-6 grid gap-10 lg:grid-cols-[1.15fr_1fr]">
        <Gallery images={product.images} />
        <div>
          <Link href={`/tienda/${product.partner.slug}`} className="text-sm font-semibold text-muted hover:text-ink hover:underline">
            {product.partner.business_name} · Ver tienda
          </Link>
          <h1 className="mt-1 font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">{product.name}</h1>
          <p className="mt-4 flex flex-wrap items-baseline gap-3">
            <span className="text-3xl font-bold">{formatPrice(product.price)}</span>
            {product.compare_at_price && (
              <>
                <span className="text-lg text-muted line-through">{formatPrice(product.compare_at_price)}</span>
                <span className="rounded-md bg-fucsia px-2 py-1 text-sm font-bold text-white">-{product.discount_pct}%</span>
              </>
            )}
          </p>
          <div className="mt-8">
            <BuyBox slug={product.slug} variants={product.variants} template={product.category.garment_template ?? null}
              item={{ name: product.name, brand: product.partner.business_name, store: product.partner.slug,
                price: product.price, image: product.images[0]?.url ?? null }} />
          </div>
          {product.adaptive.length > 0 && (
            <section aria-labelledby="adaptable" className="mt-8 rounded-2xl bg-surface p-5 ring-1 ring-line">
              <h2 id="adaptable" className="flex items-center gap-2 font-bold"><Accessibility size={20} aria-hidden /> Moda adaptable</h2>
              <ul className="mt-3 space-y-2">
                {product.adaptive.filter((k) => ADAPTIVE[k]).map((k) => (
                  <li key={k} className="flex gap-2 text-sm">
                    <Check size={18} className="mt-0.5 shrink-0 text-emerald-700" aria-hidden />
                    <span><span className="font-semibold">{ADAPTIVE[k].label}.</span> <span className="text-muted">{ADAPTIVE[k].hint}</span></span>
                  </li>
                ))}
              </ul>
              <Link href="/moda-adaptable" className="mt-3 inline-block text-sm font-semibold text-fucsia underline">Ver más moda adaptable</Link>
            </section>
          )}
          <section className="mt-8 border-t border-line pt-6">
            <h2 className="font-bold">Descripción</h2>
            <p className="mt-2 text-muted">{product.description}</p>
            {product.material && <p className="mt-3 text-sm"><span className="font-semibold">Material:</span> {product.material}</p>}
          </section>
          {credits.length > 0 && (
            <p className="mt-6 text-xs text-muted">
              Foto:{" "}
              {credits.map((c, n) => (
                <span key={c.url}>{n > 0 && "; "}<a href={c.credit_url ?? "#"} className="underline" rel="nofollow noopener" target="_blank">{c.credit_author}</a>, {c.credit_license}</span>
              ))}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Filas tipo Falabella bajo la ficha. */
async function Related({ params }: PageProps<"/p/[slug]">) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return null;
  const rec = await getRecommendations([slug]);
  return (
    <div className="border-t border-line">
      <Rail title="Complementa el outfit" products={rec.complements} size="sm" />
      <Rail title="Más opciones similares" products={rec.similar} size="sm" />
      <Rail title={`Más de ${product.partner.business_name}`} href={`/tienda/${product.partner.slug}`} products={rec.store} size="sm" />
      <RecentViews exclude={slug} />
    </div>
  );
}

export default function Page(props: PageProps<"/p/[slug]">) {
  return (
    <>
      <Suspense fallback={<div className="mx-auto h-[70vh] max-w-7xl animate-pulse px-4 py-8"><div className="h-full rounded-3xl bg-line/50" /></div>}>
        <Product {...props} />
      </Suspense>
      <Suspense fallback={null}>
        <Related {...props} />
      </Suspense>
    </>
  );
}
