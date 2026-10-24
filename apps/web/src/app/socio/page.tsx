import Link from "next/link";
import { RequireRole } from "@/components/auth/require-role";

export const metadata = { title: "Panel de socio" };

export default function Page() {
  return (
    <RequireRole roles={["partner"]}>
      <div className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Panel de socia</h1>
        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          <Link href="/socio/pedidos" className="block rounded-2xl bg-ink p-5 text-white">
            <span className="block font-semibold">Pedidos</span>
            <span className="mt-1 block text-sm opacity-75">Prepara, envía y registra el código de seguimiento.</span>
          </Link>
          <div className="rounded-2xl bg-surface p-5 ring-1 ring-line">
            <span className="block font-semibold">Mis prendas</span>
            <span className="mt-1 block text-sm text-muted">Publicar y editar prendas: muy pronto.</span>
          </div>
        </div>
      </div>
    </RequireRole>
  );
}
