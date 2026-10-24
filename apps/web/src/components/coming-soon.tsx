import Link from "next/link";

export function ComingSoon({ title, text }: { title: string; text: string }) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-20 text-center">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">{title}</h1>
      <p className="mt-3 text-lg text-muted">{text}</p>
      <Link href="/" className="mt-8 inline-block rounded-full bg-ink px-7 py-3 font-bold text-white">
        Volver al inicio
      </Link>
    </div>
  );
}
