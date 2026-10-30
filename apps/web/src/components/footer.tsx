import Link from "next/link";
import { BookOpenText } from "lucide-react";
import { SITE } from "@/lib/site";
import { A11yLink } from "./a11y-panel";
import { CookieSettingsLink } from "./analytics/consent-banner";
import { Logo } from "./logo";

const COLUMNS = [
  { title: "Compra", links: [["Cómo comprar", "/ayuda/comprar"], ["Envíos", "/ayuda/envios"], ["Cambios y devoluciones", "/ayuda/devoluciones"]] },
  { title: "Tu cuenta", links: [["Mi cuenta", "/cuenta"], ["Mis pedidos", "/cuenta/pedidos"], ["Mi avatar", "/probador"]] },
  { title: "Socios", links: [["Vende con nosotros", "/socios"], ["Panel de socio", "/socio"]] },
  { title: "Legal", links: [["Términos y condiciones", "/legal/terminos"], ["Política de privacidad", "/legal/privacidad"], ["Política de cookies", "/legal/cookies"]] },
] as const;

export function Footer() {
  return (
    <footer className="mt-20 border-t border-line bg-surface">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 md:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-muted">{SITE.tagline}.</p>
          <Link
            href="/libro-de-reclamaciones"
            className="mt-5 inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-semibold hover:border-ink"
          >
            <BookOpenText size={18} /> Libro de Reclamaciones
          </Link>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <h2 className="text-sm font-bold">{col.title}</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              {col.links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className="hover:text-ink hover:underline">{label}</Link>
                </li>
              ))}
              {col.title === "Legal" && <li><CookieSettingsLink /></li>}
              {col.title === "Compra" && <li><A11yLink /></li>}
            </ul>
          </div>
        ))}
      </div>
      <p className="border-t border-line px-4 py-5 text-center text-xs text-muted">
        © {SITE.name}. Lima, Perú. Escríbenos a {SITE.supportEmail}
      </p>
    </footer>
  );
}
