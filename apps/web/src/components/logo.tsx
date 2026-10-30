import Link from "next/link";
import { SITE } from "@/lib/site";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" aria-label={`${SITE.name}, inicio`} className={`font-display text-xl font-extrabold tracking-tight sm:text-2xl ${className}`}>
      Pruébatelo<span className="text-fucsia">PE</span>
    </Link>
  );
}
