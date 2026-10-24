// Cliente para el navegador: llama a /api/* (reescrito a FastAPI por next.config.ts)

export type Role = "admin" | "partner" | "customer";

export type User = {
  id: number;
  email: string;
  full_name: string;
  phone: string | null;
  role: Role;
  email_verified: boolean;
  marketing_opt_in: boolean;
};

export type Category = {
  id: number;
  name: string;
  slug: string;
  garment_template: string | null;
  children: Category[];
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function errorMessage(body: unknown, status: number): string {
  const detail = (body as { detail?: unknown })?.detail;
  if (typeof detail === "string") return detail;
  // Errores de validación de FastAPI: [{ msg, loc }]
  if (Array.isArray(detail) && detail[0]?.msg) {
    return String(detail[0].msg).replace(/^Value error, /, "");
  }
  if (status === 429) return "Demasiados intentos. Espera un minuto e inténtalo otra vez.";
  return "No pudimos completar la acción. Inténtalo otra vez.";
}

async function raw<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, errorMessage(body, res.status));
  return body as T;
}

let refreshing: Promise<boolean> | null = null;

function refreshSession(): Promise<boolean> {
  refreshing ??= raw("/auth/refresh", { method: "POST" })
    .then(() => true)
    .catch(() => false)
    .finally(() => (refreshing = null));
  return refreshing;
}

/** Igual que raw(), pero si el access token venció intenta renovarlo una vez. */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  try {
    return await raw<T>(path, init);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401 && !path.startsWith("/auth/")) {
      if (await refreshSession()) return raw<T>(path, init);
    }
    throw e;
  }
}

export const post = <T>(path: string, data?: unknown) =>
  api<T>(path, { method: "POST", body: data === undefined ? undefined : JSON.stringify(data) });

export const patch = <T>(path: string, data: unknown) =>
  api<T>(path, { method: "PATCH", body: JSON.stringify(data) });

export async function fetchMe(): Promise<User | null> {
  try {
    return await raw<User>("/auth/me");
  } catch {
    return (await refreshSession()) ? raw<User>("/auth/me").catch(() => null) : null;
  }
}
