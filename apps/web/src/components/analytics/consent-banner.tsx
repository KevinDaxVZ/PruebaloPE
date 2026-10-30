"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getConsent, openConsentSettings, setConsent } from "@/lib/analytics";
import { useConsent } from "./analytics";

/** Aviso de cookies: aparece hasta que el visitante elige; se reabre desde el pie de página. */
export function ConsentBanner() {
  const consent = useConsent();
  const [reopened, setReopened] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const open = () => setReopened(true);
    window.addEventListener("pruebatelo:consent-open", open);
    // el aviso depende de una cookie del navegador: se decide recién en el cliente
    const id = requestAnimationFrame(() => setMounted(true));
    return () => {
      window.removeEventListener("pruebatelo:consent-open", open);
      cancelAnimationFrame(id);
    };
  }, []);
  if (!mounted || (consent && !reopened)) return null;

  const choose = (c: "all" | "essential") => {
    setConsent(c);
    setReopened(false);
  };
  return (
    <div role="dialog" aria-labelledby="cookies-title" aria-describedby="cookies-text"
      className="fixed inset-x-0 bottom-0 z-50 p-4 sm:bottom-4 sm:left-4 sm:right-auto sm:max-w-md">
      <div className="rounded-2xl bg-white p-5 shadow-xl ring-1 ring-line">
        <h2 id="cookies-title" className="font-bold">Usamos cookies</h2>
        <p id="cookies-text" className="mt-2 text-sm text-muted">
          Usamos cookies necesarias para que la tienda funcione. Con tu permiso, también usamos cookies de
          analítica (Google Analytics y Microsoft Clarity) para saber qué páginas se visitan y mejorar la tienda.
          Puedes cambiar tu elección cuando quieras desde el pie de página.{" "}
          <Link href="/legal/cookies" className="font-semibold text-ink underline">Más información</Link>
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => choose("essential")}
            className="rounded-xl py-2.5 text-sm font-semibold ring-1 ring-line hover:ring-ink">
            Solo necesarias
          </button>
          <button type="button" onClick={() => choose("all")}
            className="rounded-xl bg-ink py-2.5 text-sm font-semibold text-white hover:opacity-90">
            Aceptar todas
          </button>
        </div>
        {getConsent() && (
          <p className="mt-3 text-xs text-muted">
            Elección actual: {getConsent() === "all" ? "todas las cookies" : "solo necesarias"}.
          </p>
        )}
      </div>
    </div>
  );
}

/** Enlace del pie de página para volver a abrir el aviso. */
export function CookieSettingsLink() {
  return (
    <button type="button" onClick={openConsentSettings} className="hover:text-ink hover:underline">
      Preferencias de cookies
    </button>
  );
}
