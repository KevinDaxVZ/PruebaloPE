import type { Metadata } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import { Suspense } from "react";
import { A11yPanel } from "@/components/a11y-panel";
import { Analytics } from "@/components/analytics/analytics";
import { ConsentBanner } from "@/components/analytics/consent-banner";
import { ChatWidget } from "@/components/chat/chat-widget";
import { SessionProvider } from "@/components/auth/session-provider";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { A11Y_SCRIPT } from "@/lib/a11y-script";
import { LEGACY_STORAGE_SCRIPT } from "@/lib/legacy-storage";
import { SITE } from "@/lib/site";
import "./globals.css";

const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: `${SITE.name}: moda que te pruebas antes de comprar`, template: `%s | ${SITE.name}` },
  description: SITE.tagline,
  // Google Search Console: verificación del dominio (GOOGLE_SITE_VERIFICATION en el entorno de compilación)
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: A11Y_SCRIPT pone los data-* del modo accesible en <html> antes de hidratar
    <html lang="es-PE" className={`${figtree.variable} ${bricolage.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LEGACY_STORAGE_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: A11Y_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <a href="#contenido"
          className="sr-only rounded-full bg-white px-5 py-3 font-semibold text-ink shadow-lg focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100]">
          Saltar al contenido
        </a>
        <SessionProvider>
          <Header />
          <main id="contenido" tabIndex={-1} className="flex-1 outline-none">{children}</main>
          <Footer />
          <ChatWidget />
          <ConsentBanner />
          <A11yPanel />
          <Suspense fallback={null}>
            <Analytics />
          </Suspense>
        </SessionProvider>
      </body>
    </html>
  );
}
