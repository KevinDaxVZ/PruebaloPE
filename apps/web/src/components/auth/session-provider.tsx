"use client";

import { createContext, use, useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { fetchMe, post, type User } from "@/lib/api";

type Session = {
  user: User | null;
  loading: boolean;
  setUser: (u: User | null) => void;
  logout: () => Promise<void>;
};

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMe().then((u) => {
      setUser(u);
      setLoading(false);
    });
  }, []);

  const logout = useCallback(async () => {
    await post("/auth/logout").catch(() => null);
    setUser(null);
  }, []);

  return <SessionContext value={{ user, loading, setUser, logout }}>{children}</SessionContext>;
}

export function useSession(): Session {
  const ctx = use(SessionContext);
  if (!ctx) throw new Error("useSession debe usarse dentro de <SessionProvider>");
  return ctx;
}
