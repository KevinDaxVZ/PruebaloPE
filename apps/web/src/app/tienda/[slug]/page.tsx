import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Store } from "lucide-react";
import { Listing, ListingSkeleton } from "@/components/catalog/listing";
import { getStore } from "@/lib/catalog";
import { SITE } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/tienda/[slug]">): Promise<Metadata> {
  const store = await getStore((await params).slug).catch(() => null);
  return store
    ? { title: store.business_name, description: `Todo lo que vende ${store.business_name} en ${SITE.name}.` }
    : { title: "Tienda" };
}

const since = (iso: string) => new Intl.DateTimeFormat("es-PE", { month: "long", year: "numeric" }).format(new Date(iso));

async function Content({ params, searchParams }: PageProps<"/tienda/[slug]">) {
  const { slug } = await params;
  const store = await getStore(slug);
  if (!store) notFound();
  return (
    <>
      <header className="mx-auto max-w-7xl px-4 pt-8">
        <div className="flex items-center gap-5 rounded-3xl bg-ink p-6 text-white sm:p-8">
          <span aria-hidden="true" className="grid size-16 shrink-0 place-items-center rounded-full bg-fucsia font-display text-3xl font-extrabold sm:size-20 sm:text-4xl">
            {store.business_name.charAt(0)}
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-sm opacity-75"><Store size={14} /> Tienda en {SITE.name}</p>
            <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{store.business_name}</h1>
            <p className="mt-1 text-sm opacity-75">
              {store.product_count} {store.product_count === 1 ? "prenda" : "prendas"} · Vende con nosotros desde {since(store.since)}
            </p>
          </div>
        </div>
      </header>
      <Listing params={{ ...(await searchParams), store: slug }} title="Todo lo que vende" heading="h2" />
    </>
  );
}

export default function Page(props: PageProps<"/tienda/[slug]">) {
  return (
    <Suspense fallback={<ListingSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}
