import Image from "next/image";
import Link from "next/link";
import { Accessibility } from "lucide-react";
import { formatPrice } from "@/lib/format";
import type { ProductCardData } from "@/lib/catalog";
import { ClosetIconButton } from "./closet-button";
import { MySize } from "./my-size";

export function ProductCard({ product, priority = false }: { product: ProductCardData; priority?: boolean }) {
  const { image, hover_image: hover } = product;
  return (
    <div className="relative">
      <Link href={`/p/${product.slug}`} className="group block">
        <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
          {image && (
            <Image
              src={image.url}
              alt={image.alt}
              fill
              priority={priority}
              sizes="(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 48vw"
              className={`object-contain p-3 transition-opacity duration-300 ${hover ? "group-hover:opacity-0" : ""}`}
            />
          )}
          {hover && (
            <Image
              src={hover.url}
              alt={hover.alt}
              fill
              sizes="(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 48vw"
              className="object-contain p-3 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            />
          )}
          {product.discount_pct && (
            <span className="absolute left-3 top-3 rounded-md bg-fucsia px-2 py-1 text-xs font-bold text-white">
              -{product.discount_pct}%
            </span>
          )}
          <MySize template={product.template} sizes={product.sizes} />
        </div>
        <div className="mt-3 px-0.5">
          <p className="text-xs font-semibold text-muted">{product.brand}</p>
          <h3 className="mt-0.5 line-clamp-2 text-[15px] leading-snug group-hover:underline">{product.name}</h3>
          <p className="mt-1.5 flex items-baseline gap-2">
            <span className="text-lg font-bold">{formatPrice(product.price)}</span>
            {product.compare_at_price && (
              <span className="text-sm text-muted line-through">{formatPrice(product.compare_at_price)}</span>
            )}
          </p>
          {product.colors.length > 0 && (
            <span className="mt-2 flex gap-1.5" aria-label={`${product.colors.length} colores`}>
              {product.colors.map((hex) => (
                <span key={hex} className="size-3.5 rounded-full ring-1 ring-black/15" style={{ background: hex }} />
              ))}
            </span>
          )}
          {product.adaptive?.length > 0 && (
            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-ink/5 px-2 py-0.5 text-xs font-semibold text-ink">
              <Accessibility size={14} aria-hidden /> Moda adaptable
            </span>
          )}
        </div>
      </Link>
      {/* fuera del <Link>: un botón no puede ir dentro de un enlace */}
      {product.template && (
        <ClosetIconButton item={{ slug: product.slug, name: product.name, image: product.image?.url ?? null, template: product.template }} />
      )}
    </div>
  );
}
