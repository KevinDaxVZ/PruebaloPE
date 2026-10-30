import { ComingSoon } from "@/components/coming-soon";
import { SITE } from "@/lib/site";

export const metadata = { title: "Vende con nosotros" };

export default function Page() {
  return <ComingSoon title="Vende con nosotros" text={`Escríbenos a ${SITE.supportEmail} y te contamos cómo publicar tus prendas.`} />;
}
