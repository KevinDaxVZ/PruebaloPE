import Link from "next/link";
import { Camera, Ruler, Shirt } from "lucide-react";
import { AvatarPreview } from "@/components/avatar-preview";
import { ProductCard } from "@/components/catalog/product-card";
import { getCategories, getProducts, type ProductCardData } from "@/lib/catalog";

const STEPS = [
  { icon: Ruler, title: "Crea tu avatar", text: "Indica tu altura, peso y medidas, o elige tu contextura." },
  { icon: Camera, title: "Sube una foto", text: "Tu avatar toma tu rostro. La foto es privada y la puedes borrar cuando quieras." },
  { icon: Shirt, title: "Pruébate la ropa", text: "Míralo de frente, de perfil y de espalda, con la talla que elijas." },
];

function Rail({ title, href, products }: { title: string; href: string; products: ProductCardData[] }) {
  if (products.length === 0) return null;
  return (
    <section aria-label={title} className="mx-auto max-w-7xl px-4 py-10">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-display text-3xl font-bold">{title}</h2>
        <Link href={href} className="text-sm font-semibold text-fucsia hover:underline">Ver todo</Link>
      </div>
      <ul className="mt-6 grid auto-cols-[46%] grid-flow-col gap-4 overflow-x-auto pb-2 [scrollbar-width:thin] sm:auto-cols-[30%] lg:auto-cols-[calc((100%-4rem)/5)]">
        {products.map((p) => <li key={p.id}><ProductCard product={p} /></li>)}
      </ul>
    </section>
  );
}

export default async function Home() {
  const [categories, latest, deals] = await Promise.all([
    getCategories(),
    getProducts({ sort: "new", per_page: "10" }).catch(() => null),
    getProducts({ sort: "discount", per_page: "10" }).catch(() => null),
  ]);

  return (
    <>
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-12 pt-10 md:grid-cols-[1.1fr_1fr] md:pt-16">
        <div>
          <h1 className="font-display text-5xl font-extrabold leading-[0.95] tracking-tight sm:text-6xl lg:text-7xl">
            Pruébatelo antes de comprarlo.
          </h1>
          <p className="mt-6 max-w-md text-lg text-muted">
            Arma tu avatar con tus medidas y tu rostro, y mira cómo te queda cada prenda de nuestras
            marcas peruanas antes de pagar.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/probador"
              className="rounded-full bg-fucsia px-7 py-3.5 font-bold text-white hover:bg-fucsia-dark"
            >
              Crear mi avatar
            </Link>
            <Link
              href="/c/mujer"
              className="rounded-full px-7 py-3.5 font-bold ring-1 ring-ink hover:bg-ink hover:text-white"
            >
              Ver la tienda
            </Link>
          </div>
        </div>
        <AvatarPreview />
      </section>

      {categories.length > 0 && (
        <section aria-labelledby="cats" className="mx-auto max-w-7xl px-4 py-10">
          <h2 id="cats" className="font-display text-3xl font-bold">Compra por categoría</h2>
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {categories.map((c, i) => (
              <li key={c.id}>
                <Link
                  href={`/c/${c.slug}`}
                  className={`flex h-36 flex-col justify-between rounded-2xl p-5 transition-transform hover:-translate-y-0.5 ${
                    i === 0 ? "bg-fucsia text-white" : i === 1 ? "bg-ink text-white" : "bg-surface ring-1 ring-line"
                  }`}
                >
                  <span className="font-display text-2xl font-bold">{c.name}</span>
                  <span className="text-sm opacity-75">
                    {c.children.slice(0, 3).map((s) => s.name).join(", ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Rail title="Novedades" href="/buscar?sort=new" products={latest?.items ?? []} />
      <Rail title="Ofertas" href="/buscar?sort=discount"
        products={(deals?.items ?? []).filter((p) => p.discount_pct)} />

      <section aria-labelledby="como" className="mx-auto max-w-7xl px-4 py-10">
        <h2 id="como" className="font-display text-3xl font-bold">Cómo funciona el probador</h2>
        <ol className="mt-6 grid gap-6 md:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="flex gap-4">
              <span className="font-display text-5xl font-extrabold text-line">{i + 1}</span>
              <div>
                <h3 className="flex items-center gap-2 text-lg font-bold">
                  <Icon size={20} className="text-fucsia" /> {title}
                </h3>
                <p className="mt-1 text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-ink px-8 py-10 text-white md:flex-row md:items-center">
          <div>
            <h2 className="font-display text-3xl font-bold">¿Tienes una marca de ropa?</h2>
            <p className="mt-2 max-w-lg opacity-80">
              Publica tus prendas y véndelas a todo el Perú. Solo pagas una comisión cuando vendes.
            </p>
          </div>
          <Link href="/socios" className="rounded-full bg-azafran px-7 py-3.5 font-bold text-ink hover:brightness-95">
            Quiero ser socio
          </Link>
        </div>
      </section>
    </>
  );
}
