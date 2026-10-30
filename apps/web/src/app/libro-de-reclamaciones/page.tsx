import { ComingSoon } from "@/components/coming-soon";
import { SITE } from "@/lib/site";

export const metadata = { title: "Libro de Reclamaciones" };

export default function Page() {
  return <ComingSoon title="Libro de Reclamaciones" text={`Formulario en preparación. Mientras tanto, escríbenos a ${SITE.supportEmail}.`} />;
}
