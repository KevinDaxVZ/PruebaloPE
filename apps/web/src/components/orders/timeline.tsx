import { Check } from "lucide-react";
import { CARRIER_LABEL, formatDate, formatTime, PACKAGE_LABEL, type Package, type PackageStatus } from "@/lib/orders";

const STEPS: PackageStatus[] = ["paid", "preparing", "shipped", "delivered"];

/** Seguimiento de un paquete: los pasos hechos con su hora, los que faltan en gris. */
export function Timeline({ pkg }: { pkg: Package }) {
  if (pkg.status === "cancelled") {
    return <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">Este paquete se canceló.</p>;
  }
  const current = pkg.status ? STEPS.indexOf(pkg.status) : -1;
  const at = (s: PackageStatus) => pkg.events.findLast((e) => e.status === s)?.created_at;
  const notes = pkg.events.filter((e) => e.note);

  return (
    <ol className="relative">
      {STEPS.map((step, i) => {
        const done = i <= current;
        const time = at(step);
        return (
          <li key={step} className="relative flex gap-3 pb-6 last:pb-0">
            {i < STEPS.length - 1 && (
              <span aria-hidden className={`absolute left-[15px] top-8 h-[calc(100%-2rem)] w-0.5 ${i < current ? "bg-emerald-700" : "bg-line"}`} />
            )}
            <span className={`grid size-8 shrink-0 place-items-center rounded-full ${done ? "bg-emerald-700 text-white" : "bg-paper ring-2 ring-line"}`}>
              {done && <Check size={16} strokeWidth={3} />}
            </span>
            <div className={done ? "" : "text-muted"}>
              <p className="font-bold">{PACKAGE_LABEL[step]}</p>
              {time && <p className="text-sm text-muted">{formatDate(time)}, {formatTime(time)}</p>}
              {step === "shipped" && done && pkg.carrier && (
                <p className="mt-1 text-sm">
                  {CARRIER_LABEL[pkg.carrier]}
                  {pkg.tracking_code && <> · código <b className="select-all font-mono">{pkg.tracking_code}</b></>}
                </p>
              )}
            </div>
          </li>
        );
      })}
      {notes.map((e) => (
        <p key={e.created_at} className="mt-4 rounded-xl bg-azafran/30 px-4 py-2 text-sm">{e.note}</p>
      ))}
    </ol>
  );
}
