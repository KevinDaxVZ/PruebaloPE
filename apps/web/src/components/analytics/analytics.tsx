"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { CLARITY_ID, GA_ID, getConsent, track, type Consent, type EventName } from "@/lib/analytics";

function subscribe(cb: () => void) {
  window.addEventListener("pruebatelo:consent", cb);
  return () => window.removeEventListener("pruebatelo:consent", cb);
}

/** Elección de cookies del visitante (null en el servidor o si aún no eligió). */
export function useConsent(): Consent | null {
  return useSyncExternalStore(subscribe, getConsent, () => null);
}

let lastPath: string | null = null;

/** Página vista en cada cambio de ruta (la app navega sin recargar). Cambiar filtros u orden no cuenta. */
function PageViews() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname === lastPath) return;
    lastPath = pathname;
    track("page_view");
  }, [pathname]);
  return null;
}

/** Analítica del sitio: eventos propios siempre (anónimos sin consentimiento); GA4 y Clarity solo con consentimiento. */
export function Analytics() {
  const consent = useConsent();
  const allowed = consent === "all";
  return (
    <>
      <PageViews />
      {allowed && GA_ID && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
          <Script id="ga-init" strategy="afterInteractive">{`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            window.gtag = gtag;
            window['ga-disable-${GA_ID}'] = false;
            gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
            gtag('js', new Date());
            gtag('config', '${GA_ID}');
          `}</Script>
        </>
      )}
      {allowed && CLARITY_ID && (
        <Script id="clarity-init" strategy="afterInteractive">{`
          (function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
          t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
          y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${CLARITY_ID}");
        `}</Script>
      )}
    </>
  );
}

/** Registra un evento al mostrarse (por ejemplo, la vista de un producto). */
export function TrackView({ name, product, label }: { name: EventName; product?: string; label?: string }) {
  useEffect(() => {
    track(name, { product, label });
  }, [name, product, label]);
  return null;
}
