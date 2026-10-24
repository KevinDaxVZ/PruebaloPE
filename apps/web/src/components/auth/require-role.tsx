"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { ReactNode } from "react";
import type { Role } from "@/lib/api";
import { useSession } from "./session-provider";

/** Protección en el cliente; la API valida el rol en cada endpoint igualmente. */
export function RequireRole({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, loading } = useSession();
  const router = useRouter();
  const allowed = !!user && (!roles || roles.includes(user.role));

  useEffect(() => {
    if (!loading && !user) router.replace(`/ingresar?next=${encodeURIComponent(location.pathname)}`);
  }, [loading, user, router]);

  if (loading || !user) return <p className="mx-auto max-w-7xl px-4 py-12 text-muted">Cargando…</p>;
  if (!allowed) return <p className="mx-auto max-w-7xl px-4 py-12">No tienes permiso para ver esta página.</p>;
  return children;
}
