import { Suspense } from "react";
import { TrackView } from "@/components/analytics/analytics";
import { Listing, ListingSkeleton } from "@/components/catalog/listing";

export const metadata = { title: "Buscar" };

async function Content({ searchParams }: PageProps<"/buscar">) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  return (
    <>
      {q && <TrackView name="search" label={q.slice(0, 120)} />}
      <Listing params={params} title={q ? `Resultados para “${q}”` : "Todos los productos"} />
    </>
  );
}

export default function Page(props: PageProps<"/buscar">) {
  return (
    <Suspense fallback={<ListingSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}
