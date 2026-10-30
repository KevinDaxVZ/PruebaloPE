import { Suspense } from "react";
import { Listing, ListingSkeleton } from "@/components/catalog/listing";

export const metadata = {
  title: "Moda adaptable",
  description: "Prendas fáciles de poner y de llevar: cierres magnéticos o con velcro, sin botones, apertura lateral y cortes " +
    "pensados para quien pasa el día sentado.",
};

async function Content({ searchParams }: PageProps<"/moda-adaptable">) {
  return <Listing params={{ ...(await searchParams), adaptable: "1" }} title="Moda adaptable" intro={metadata.description} />;
}

export default function Page(props: PageProps<"/moda-adaptable">) {
  return (
    <Suspense fallback={<ListingSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}
