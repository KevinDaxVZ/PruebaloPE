import Link from "next/link";
import { SITE } from "@/lib/site";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`font-display text-2xl font-extrabold tracking-tight ${className}`}>
      {SITE.name.toLowerCase()}
      <span className="text-fucsia">.</span>
    </Link>
  );
}
