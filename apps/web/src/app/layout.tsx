import type { Metadata } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import { Suspense } from "react";
import { Analytics } from "@/components/analytics/analytics";
import { ConsentBanner } from "@/components/analytics/consent-banner";
import { ChatWidget } from "@/components/chat/chat-widget";
import { SessionProvider } from "@/components/auth/session-provider";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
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
    <html lang="es-PE" className={`${figtree.variable} ${bricolage.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LEGACY_STORAGE_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <SessionProvider>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
          <ChatWidget />
          <ConsentBanner />
          <Suspense fallback={null}>
            <Analytics />
          </Suspense>
        </SessionProvider>
      </body>
    </html>
  );
}
