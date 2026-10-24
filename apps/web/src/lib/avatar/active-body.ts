// Cuerpo del perfil activo para recomendar talla fuera del probador (tarjetas del catálogo).
// Solo si el cliente ya guardó un avatar: sin eso no inventamos una talla.
import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/session-provider";
import type { Body } from "./body";
import { activeProfileId, loadProfiles } from "./store";

const TTL = 60_000;
let cache: { key: string; at: number; promise: Promise<Body | null> } | null = null;

/** Una sola consulta compartida por todas las tarjetas de la página. */
function activeBody(userId: number | null): Promise<Body | null> {
  const key = `${userId ?? "anon"}:${activeProfileId() ?? ""}`;
  if (!cache || cache.key !== key || Date.now() - cache.at > TTL) {
    const promise = loadProfiles(userId != null)
      .then((list) => (list.find((p) => p.id === activeProfileId()) ?? list[0])?.body ?? null)
      .catch(() => null);
    cache = { key, at: Date.now(), promise };
  }
  return cache.promise;
}

export function useActiveBody(): Body | null {
  const { user, loading } = useSession();
  const [body, setBody] = useState<Body | null>(null);
  useEffect(() => {
    if (loading) return;
    let alive = true;
    activeBody(user?.id ?? null).then((b) => { if (alive) setBody(b); });
    return () => { alive = false; };
  }, [loading, user?.id]);
  return body;
}
