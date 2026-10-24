import type { Metadata } from "next";
import { Suspense } from "react";
import { Listing, ListingSkeleton } from "@/components/catalog/listing";
import { getProducts } from "@/lib/catalog";

export async function generateMetadata({ params }: PageProps<"/c/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const data = await getProducts({ category: slug, per_page: "1" }).catch(() => null);
  return { title: data?.category?.name ?? "Catálogo" };
}

async function Content({ params, searchParams }: PageProps<"/c/[slug]">) {
  const { slug } = await params;
  return <Listing params={{ ...(await searchParams), category: slug }} />;
}

export default function Page(props: PageProps<"/c/[slug]">) {
  return (
    <Suspense fallback={<ListingSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}
