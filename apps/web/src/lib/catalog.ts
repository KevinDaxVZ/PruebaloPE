import type { GarmentStyle } from "./avatar/fit";
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { Category } from "./api";

const API_URL = process.env.API_URL ?? "http://localhost:8000";

export type ProductImage = {
  url: string;
  width: number;
  height: number;
  view: "front" | "back" | "side" | "detail" | "model";
  alt: string;
  credit_author: string | null;
  credit_license: string | null;
  credit_url: string | null;
  cutout_url?: string | null; // prenda recortada (sin fondo ni modelo) para el probador
};

/** Una talla en la tarjeta: stock de todos los colores y medidas (para "Tu talla"). */
export type CardSize = { size: string; stock: number; measurements: Record<string, number> };

export type ProductCardData = {
  id: number;
  slug: string;
  name: string;
  price: string;
  compare_at_price: string | null;
  discount_pct: number | null;
  brand: string;
  brand_slug: string;
  image: ProductImage | null;
  hover_image: ProductImage | null;
  colors: string[];
  template: string | null; // null: no se puede probar en el avatar
  sizes: CardSize[];
  adaptive: string[]; // moda adaptable (claves de lib/adaptive.ts)
};

export type Store = { business_name: string; slug: string; product_count: number; since: string };
export type Recommendations = { complements: ProductCardData[]; similar: ProductCardData[]; store: ProductCardData[] };

export type Facet = { value: string; label: string; count: number; hex: string | null };
export type CategoryRef = { name: string; slug: string; garment_template?: string | null };

export type ProductPage = {
  items: ProductCardData[];
  total: number;
  page: number;
  pages: number;
  category: CategoryRef | null;
  subcategories: CategoryRef[];
  sizes: Facet[];
  colors: Facet[];
  brands: Facet[];
  adaptive: Facet[];
  price_min: string | null;
  price_max: string | null;
};

export type Variant = {
  id: number;
  sku: string;
  size: string;
  color_name: string;
  color_hex: string;
  stock: number;
  measurements: Record<string, number>;
};

export type ProductDetail = Omit<ProductCardData, "image" | "hover_image" | "colors" | "brand" | "brand_slug" | "template" | "sizes"> & {
  description: string;
  material: string | null;
  partner: { business_name: string; slug: string };
  category: CategoryRef;
  breadcrumb: CategoryRef[];
  images: ProductImage[];
  variants: Variant[];
  style: GarmentStyle | null;
};

export type ListParams = Record<string, string | string[] | undefined>;

export async function getCategories(): Promise<Category[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("categories");
  try {
    const res = await fetch(`${API_URL}/categories`);
    if (!res.ok) return [];
    return (await res.json()) as Category[];
  } catch {
    // API caída (p. ej. durante el build): el menú se muestra vacío hasta revalidar
    return [];
  }
}

const LIST_KEYS = ["category", "store", "q", "sizes", "colors", "brands", "adaptive", "adaptable", "min_price", "max_price", "sort",
  "page", "per_page"];

/** Listado de productos. null = la categoría no existe. */
export async function getProducts(params: ListParams): Promise<ProductPage | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("products");
  const qs = new URLSearchParams();
  for (const key of LIST_KEYS) {
    const v = params[key];
    for (const item of Array.isArray(v) ? v : v ? [v] : []) qs.append(key, item);
  }
  const res = await fetch(`${API_URL}/products?${qs}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status}`);
  return (await res.json()) as ProductPage;
}

export async function getProduct(slug: string): Promise<ProductDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("products", `product:${slug}`);
  const res = await fetch(`${API_URL}/products/${encodeURIComponent(slug)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status}`);
  return (await res.json()) as ProductDetail;
}

export async function getStore(slug: string): Promise<Store | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("products", `store:${slug}`);
  const res = await fetch(`${API_URL}/partners/${encodeURIComponent(slug)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status}`);
  return (await res.json()) as Store;
}

export async function getRecommendations(slugs: string[]): Promise<Recommendations> {
  "use cache";
  cacheLife("minutes");
  cacheTag("products");
  const qs = new URLSearchParams(slugs.map((s) => ["slugs", s]));
  const res = await fetch(`${API_URL}/recommendations?${qs}`);
  if (!res.ok) return { complements: [], similar: [], store: [] };
  return (await res.json()) as Recommendations;
}

/** La ficha como tarjeta (para "Vistos recientemente"). */
export function cardFromDetail(p: ProductDetail): ProductCardData {
  const sizes = new Map<string, CardSize>();
  for (const v of p.variants) {
    const prev = sizes.get(v.size);
    if (prev) prev.stock += v.stock;
    else sizes.set(v.size, { size: v.size, stock: v.stock, measurements: v.measurements });
  }
  return {
    id: p.id, slug: p.slug, name: p.name, price: p.price, compare_at_price: p.compare_at_price,
    discount_pct: p.discount_pct, brand: p.partner.business_name, brand_slug: p.partner.slug,
    image: p.images[0] ?? null, hover_image: p.images[1] ?? null,
    colors: [...new Set(p.variants.map((v) => v.color_hex))],
    template: p.category.garment_template ?? null, sizes: [...sizes.values()], adaptive: p.adaptive,
  };
}
