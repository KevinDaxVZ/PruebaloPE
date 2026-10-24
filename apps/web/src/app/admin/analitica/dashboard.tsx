"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RequireRole } from "@/components/auth/require-role";
import { api } from "@/lib/api";

type Ranked = { key: string; count: number };
type Summary = {
  days: number;
  totals: {
    page_views: number; visitors: number; sessions: number; product_views: number; searches: number;
    tryon_opens: number; tryon_adds: number; signups: number; consent_rate: number;
  };
  daily: { date: string; page_views: number; visitors: number }[];
  top_products: { slug: string; name: string; partner: string; views: number; tryons: number }[];
  top_searches: Ranked[];
  sources: Ranked[];
  devices: Ranked[];
  top_pages: Ranked[];
  sizes_tried: Ranked[];
};

const PERIODS = [7, 30, 90] as const;
const fmt = new Intl.NumberFormat("es-PE");
const DEVICE = { mobile: "Celular", tablet: "Tablet", desktop: "Computadora" } as Record<string, string>;
const dayLabel = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("es-PE", opts);

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-line">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl font-extrabold tabular-nums">{value}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}

/** Páginas vistas por día: una sola serie, columnas con detalle al pasar el mouse o enfocar. */
function DailyChart({ daily }: { daily: Summary["daily"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...daily.map((d) => d.page_views));
  const H = 180;
  const every = Math.ceil(daily.length / 7); // etiquetas del eje x espaciadas
  const active = hover !== null ? daily[hover] : null;
  return (
    <figure className="rounded-2xl bg-white p-5 ring-1 ring-line">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-bold">Páginas vistas por día</span>
        <span className="text-sm tabular-nums text-muted" aria-live="polite">
          {active
            ? `${dayLabel(active.date, { weekday: "short", day: "numeric", month: "short" })}: ${fmt.format(active.page_views)} páginas · ${fmt.format(active.visitors)} visitantes`
            : `Máximo: ${fmt.format(max)} en un día`}
        </span>
      </figcaption>
      <div className="relative mt-4" style={{ height: H }}>
        {[0.5, 1].map((f) => (
          <div key={f} className="absolute inset-x-0 border-t border-line" style={{ bottom: H * f }}>
            <span className="absolute -top-2.5 right-0 bg-white pl-1 text-[11px] tabular-nums text-muted">{fmt.format(Math.round(max * f))}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-end gap-[2px] border-b border-line pr-10">
          {daily.map((d, i) => (
            <button
              key={d.date}
              type="button"
              aria-label={`${dayLabel(d.date, { day: "numeric", month: "long" })}: ${d.page_views} páginas vistas`}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="group flex h-full flex-1 items-end justify-center focus-visible:outline-none"
            >
              <span
                className={`block w-full max-w-6 rounded-t ${hover === i ? "bg-fucsia-dark" : "bg-fucsia"} group-focus-visible:ring-2 group-focus-visible:ring-ink`}
                style={{ height: d.page_views ? Math.max(3, (d.page_views / max) * H) : 0 }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="mt-2 flex gap-[2px] pr-10 text-[11px] text-muted">
        {daily.map((d, i) => (
          <span key={d.date} className="flex-1 text-center">
            {i % every === 0 ? dayLabel(d.date, { day: "numeric", month: "short" }) : ""}
          </span>
        ))}
      </div>
    </figure>
  );
}

function Ranking({ title, rows, empty, format = (k) => k }: {
  title: string; rows: Ranked[]; empty: string; format?: (k: string) => string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className="rounded-2xl bg-white p-5 ring-1 ring-line">
      <h2 className="font-bold">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{empty}</p>
      ) : (
        <ol className="mt-3 space-y-2 text-sm">
          {rows.map((r) => (
            <li key={r.key}>
              <div className="flex justify-between gap-3">
                <span className="truncate">{format(r.key)}</span>
                <span className="tabular-nums text-muted">{fmt.format(r.count)}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-paper">
                <div className="h-1.5 rounded-full bg-ink/70" style={{ width: `${(r.count / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Dashboard() {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    api<Summary>(`/admin/analytics?days=${days}`)
      .then((d) => { if (alive) { setData(d); setError(false); } })
      .catch(() => alive && setError(true));
    return () => { alive = false; };
  }, [days]);

  const t = data?.totals;
  const pct = (n: number) => `${Math.round(n * 100)} %`;
  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted"><Link href="/admin/socios" className="hover:underline">Administración</Link> / Analítica</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Analítica</h1>
        </div>
        <div role="group" aria-label="Periodo" className="flex rounded-xl bg-surface p-1 ring-1 ring-line">
          {PERIODS.map((p) => (
            <button key={p} type="button" aria-pressed={days === p} onClick={() => setDays(p)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${days === p ? "bg-ink text-white" : "text-muted hover:text-ink"}`}>
              {p} días
            </button>
          ))}
        </div>
      </div>

      {error && <p className="mt-6 text-sm text-muted">No pudimos cargar la analítica. Revisa la conexión con el servidor.</p>}
      {!data && !error && <p className="mt-6 text-muted">Cargando…</p>}
      {data && t && (
        <>
          <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Páginas vistas" value={fmt.format(t.page_views)} />
            <Stat label="Visitantes" value={fmt.format(t.visitors)}
              note={`Solo quienes aceptaron cookies (${pct(t.consent_rate)} de las visitas)`} />
            <Stat label="Productos vistos" value={fmt.format(t.product_views)} />
            <Stat label="Prendas probadas en el avatar" value={fmt.format(t.tryon_adds)}
              note={`${fmt.format(t.tryon_opens)} aperturas del probador`} />
            <Stat label="Búsquedas" value={fmt.format(t.searches)} />
            <Stat label="Visitas (sesiones)" value={fmt.format(t.sessions)} note="Con cookies aceptadas" />
            <Stat label="Cuentas nuevas" value={fmt.format(t.signups)} />
            <Stat label="Aceptan cookies" value={pct(t.consent_rate)} />
          </div>

          <div className="mt-6"><DailyChart daily={data.daily} /></div>

          <section className="mt-6 overflow-x-auto rounded-2xl bg-white ring-1 ring-line">
            <h2 className="p-5 pb-0 font-bold">Productos más vistos</h2>
            {data.top_products.length === 0 ? (
              <p className="p-5 text-sm text-muted">Aún no hay vistas de productos en este periodo.</p>
            ) : (
              <table className="mt-3 w-full min-w-[560px] text-left text-sm">
                <thead className="text-xs text-muted">
                  <tr><th className="px-5 py-2">Producto</th><th className="px-5 py-2">Socio</th>
                    <th className="px-5 py-2 text-right">Vistas</th><th className="px-5 py-2 text-right">Probado en avatar</th></tr>
                </thead>
                <tbody>
                  {data.top_products.map((p) => (
                    <tr key={p.slug} className="border-t border-line">
                      <td className="px-5 py-2.5"><Link href={`/p/${p.slug}`} className="font-semibold hover:underline">{p.name}</Link></td>
                      <td className="px-5 py-2.5 text-muted">{p.partner}</td>
                      <td className="px-5 py-2.5 text-right tabular-nums">{fmt.format(p.views)}</td>
                      <td className="px-5 py-2.5 text-right tabular-nums">{fmt.format(p.tryons)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <div className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            <Ranking title="De dónde llegan" rows={data.sources} empty="Sin visitas en este periodo." />
            <Ranking title="Lo más buscado" rows={data.top_searches} empty="Nadie buscó todavía." />
            <Ranking title="Tallas probadas en el avatar" rows={data.sizes_tried} empty="Nadie probó prendas todavía." />
            <Ranking title="Dispositivo" rows={data.devices} empty="Sin visitas en este periodo." format={(k) => DEVICE[k] ?? k} />
            <Ranking title="Páginas más vistas" rows={data.top_pages} empty="Sin visitas en este periodo." />
          </div>
          <p className="mt-6 text-xs text-muted">
            Datos propios de la tienda. Para campañas y anuncios, revisa también Google Analytics. Se guardan 13 meses
            (<code>python -m app.cli purge-events</code>).
          </p>
        </>
      )}
    </div>
  );
}

export function AnalyticsDashboard() {
  return (
    <RequireRole roles={["admin"]}>
      <Dashboard />
    </RequireRole>
  );
}
