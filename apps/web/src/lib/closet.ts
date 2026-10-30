// "Mi probador": las prendas que el cliente va juntando mientras navega para probárselas después,
// como cuando llevas varias prendas al vestidor. Vive en este navegador; no necesita sesión.
import { localList } from "./local-list";

export type ClosetItem = { slug: string; name: string; image: string | null; template: string | null };

export const MAX_CLOSET = 30;
const list = localList<ClosetItem>("pruebatelo.closet");

export const getCloset = list.get;
export const useCloset = list.use;

/** Agrega al inicio (lo último que elegiste se ve primero). */
export function addToCloset(item: ClosetItem) {
  list.set([item, ...list.get().filter((x) => x.slug !== item.slug)].slice(0, MAX_CLOSET));
}

export function removeFromCloset(slug: string) {
  list.set(list.get().filter((x) => x.slug !== slug));
}

/** Devuelve si quedó en el probador. */
export function toggleCloset(item: ClosetItem): boolean {
  if (list.get().some((x) => x.slug === item.slug)) {
    removeFromCloset(item.slug);
    return false;
  }
  addToCloset(item);
  return true;
}
