import { Outbox } from "./outbox";

export const metadata = { title: "Bandeja local", robots: { index: false } };

export default function Page() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">Bandeja de correo local</h1>
      <p className="mt-2 text-muted">
        Solo en desarrollo: como aún no hay SMTP configurado, los correos no salen a internet y se muestran aquí.
      </p>
      <div className="mt-8">
        <Outbox />
      </div>
    </div>
  );
}
