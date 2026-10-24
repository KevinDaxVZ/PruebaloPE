"use client";

import Link from "next/link";
import { CircleUserRound, ShoppingBag } from "lucide-react";
import { useSession } from "./auth/session-provider";

export function UserMenu() {
  const { user, loading } = useSession();

  return (
    <div className="flex items-center gap-1 sm:gap-3">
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
        href="/carrito"
        aria-label="Carrito"
        className="relative rounded-full p-2 hover:bg-white/10"
      >
        <ShoppingBag size={24} strokeWidth={1.75} />
      </Link>
    </div>
  );
}
