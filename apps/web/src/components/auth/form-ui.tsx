"use client";

import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";

export function AuthCard({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-12">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">{title}</h1>
      {intro && <p className="mt-2 text-muted">{intro}</p>}
      <div className="mt-8">{children}</div>
    </div>
  );
}

export function Field({ label, hint, ...props }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  // Las contraseñas llevan un ojito para verlas mientras se escriben
  const [shown, setShown] = useState(false);
  const secret = props.type === "password";
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <span className="relative mt-1.5 block">
        <input
          {...props}
          type={secret && shown ? "text" : props.type}
          className={`block w-full rounded-xl border border-line bg-surface px-4 py-3 text-[15px] outline-none focus:border-ink ${secret ? "pr-12" : ""}`}
        />
        {secret && (
          <button type="button" onClick={() => setShown((v) => !v)} aria-pressed={shown}
            aria-label={shown ? "Ocultar contraseña" : "Mostrar contraseña"} title={shown ? "Ocultar contraseña" : "Mostrar contraseña"}
            className="absolute inset-y-0 right-1 my-auto grid size-10 place-items-center rounded-lg text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-ink">
            {shown ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        )}
      </span>
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-full bg-fucsia py-3.5 font-bold text-white hover:bg-fucsia-dark disabled:opacity-60"
    >
      {pending ? "Un momento…" : children}
    </button>
  );
}

export function Notice({ kind, children }: { kind: "error" | "ok"; children: ReactNode }) {
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={`rounded-xl px-4 py-3 text-sm ${
        kind === "error" ? "bg-red-50 text-red-800 ring-1 ring-red-200" : "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200"
      }`}
    >
      {children}
    </p>
  );
}
