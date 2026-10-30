"use client";

import Link from "next/link";
import { CircleUserRound, ShoppingBag } from "lucide-react";
import { Hanger } from "@/components/icons/hanger";
import { cartCount, useCart } from "@/lib/cart";
import { useCloset } from "@/lib/closet";
import { A11yButton } from "./a11y-panel";
import { useSession } from "./auth/session-provider";

export function UserMenu() {
  const { user, loading } = useSession();
  const count = cartCount(useCart());
  const closet = useCloset().length;

  return (
    <div className="flex items-center gap-1 sm:gap-3">
      <A11yButton />
      <Link
        href={user ? "/cuenta" : "/ingresar"}
        className="flex items-center gap-2 rounded-full px-2 py-2 text-sm hover:bg-white/10 sm:px-3"
      >
        <CircleUserRound size={24} strokeWidth={1.75} />
        <span className="hidden leading-tight md:block">
          {loading ? (
            <span className="inline-block h-4 w-20 animate-pulse rounded bg-white/20" />
          ) : user ? (
            <>
              <span className="block text-xs opacity-75">Hola,</span>
              <span className="font-semibold">{user.full_name.split(" ")[0]}</span>
            </>
          ) : (
            <>
              <span className="block text-xs opacity-75">Hola,</span>
              <span className="font-semibold">Ingresa o regístrate</span>
            </>
          )}
        </span>
      </Link>
      <Link
        href="/probador"
        aria-label={closet ? `Mi probador, ${closet} ${closet === 1 ? "prenda" : "prendas"} para probarte` : "Mi probador"}
        title="Mi probador"
        className="relative rounded-full p-2 hover:bg-white/10"
      >
        <Hanger size={26} />
        {closet > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-white px-1 text-[11px] font-bold leading-5 text-ink">
            {closet}
          </span>
        )}
      </Link>
      <Link
        href="/carrito"
        aria-label={count ? `Bolsa de compras, ${count} ${count === 1 ? "prenda" : "prendas"}` : "Bolsa de compras"}
        className="relative rounded-full p-2 hover:bg-white/10"
      >
        <ShoppingBag size={24} strokeWidth={1.75} />
        {count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-fucsia px-1 text-[11px] font-bold leading-5 text-white">
            {count}
          </span>
        )}
      </Link>
    </div>
  );
}
