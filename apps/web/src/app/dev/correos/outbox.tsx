"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Mail = { to: string; subject: string; text: string; link: string | null; sent_at: string };

export function Outbox() {
  const [mails, setMails] = useState<Mail[] | null>(null);
  const [available, setAvailable] = useState(true);

  useEffect(() => {
    const load = () =>
      api<Mail[]>("/dev/outbox").then(setMails).catch(() => setAvailable(false));
    load();
    const id = setInterval(load, 3000);
    return () => clearInterval(id);
  }, []);

  if (!available) {
    return <p className="text-muted">La bandeja local está apagada: los correos se envían por SMTP.</p>;
  }
  if (!mails) return <p className="text-muted">Cargando…</p>;
  if (mails.length === 0) {
    return <p className="rounded-2xl border border-dashed border-line p-10 text-center text-muted">Aún no hay correos. Regístrate o pide recuperar tu contraseña y aparecerán aquí.</p>;
  }

  return (
    <ul className="space-y-3">
      {mails.map((m) => (
        <li key={m.sent_at + m.to} className="rounded-2xl bg-surface p-5 ring-1 ring-line">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-bold">{m.subject}</p>
            <time className="text-xs text-muted">{new Date(m.sent_at).toLocaleString("es-PE")}</time>
          </div>
          <p className="text-sm text-muted">Para {m.to}</p>
          <p className="mt-3 text-sm">{m.text.replace(m.link ?? "", "").trim()}</p>
          {m.link && (
            <a href={m.link} className="mt-4 inline-block rounded-full bg-fucsia px-5 py-2 text-sm font-bold text-white hover:bg-fucsia-dark">
              Abrir enlace del correo
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}
