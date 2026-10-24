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

export type ProductCardData = {
  id: number;
  slug: string;
  name: string;
  price: string;
  compare_at_price: string | null;
  discount_pct: number | null;
  brand: string;
  image: ProductImage | null;
  hover_image: ProductImage | null;
  colors: string[];
};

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

export type ProductDetail = Omit<ProductCardData, "image" | "hover_image" | "colors" | "brand"> & {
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

const LIST_KEYS = ["category", "q", "sizes", "colors", "brands", "min_price", "max_price", "sort", "page", "per_page"];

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
