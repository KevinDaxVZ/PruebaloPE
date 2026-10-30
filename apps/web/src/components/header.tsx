import Link from "next/link";
import { Search } from "lucide-react";
import { getCategories } from "@/lib/catalog";
import { CategoryMenu } from "./category-menu";
import { Logo } from "./logo";
import { UserMenu } from "./user-menu";

export async function Header() {
  const categories = await getCategories();

  return (
    <header className="sticky top-0 z-40">
      <div className="bg-azafran px-4 py-1.5 text-center text-[13px] font-semibold text-ink">
        Envío gratis a todo Lima en compras desde S/ 149
      </div>
      <div className="bg-ink text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-3 sm:flex-nowrap sm:gap-4">
          <Logo className="mr-1 text-white" />
          <CategoryMenu categories={categories} />
          <form action="/buscar" role="search" className="relative order-last w-full sm:order-none sm:w-auto sm:flex-1">
            <label htmlFor="q" className="sr-only">Buscar prendas</label>
            <input
              id="q"
              name="q"
              type="search"
              placeholder="Busca polos, jeans, casacas…"
              className="w-full rounded-full border-0 bg-white py-2.5 pl-5 pr-12 text-[15px] text-ink placeholder:text-muted"
            />
            <button
              type="submit"
              aria-label="Buscar"
              className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full bg-fucsia p-2 text-white hover:bg-fucsia-dark"
            >
              <Search size={18} />
            </button>
          </form>
          <div className="ml-auto sm:ml-0">
            <UserMenu />
          </div>
        </div>
      </div>
      <nav aria-label="Categorías principales" className="border-b border-line bg-surface">
        <ul className="mx-auto flex max-w-7xl gap-6 overflow-x-auto px-4 text-sm font-medium [scrollbar-width:none]">
          <li>
            <Link href="/probador" className="block whitespace-nowrap py-3 font-bold text-fucsia">
              Probador virtual
            </Link>
          </li>
          {categories.map((c) => (
            <li key={c.id}>
              <Link href={`/c/${c.slug}`} className="block whitespace-nowrap py-3 hover:text-fucsia">
                {c.name}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/moda-adaptable" className="block whitespace-nowrap py-3 hover:text-fucsia">
              Moda adaptable
            </Link>
          </li>
          <li>
            <Link href="/socios" className="block whitespace-nowrap py-3 text-muted hover:text-fucsia">
              Vende con nosotros
            </Link>
          </li>
        </ul>
      </nav>
    </header>
  );
}
