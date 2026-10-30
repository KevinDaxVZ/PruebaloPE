// "Vistos recientemente": las últimas fichas que abrió el cliente en este navegador.
import type { ProductCardData } from "./catalog";
import { localList } from "./local-list";

const MAX = 12;
const list = localList<ProductCardData>("pruebatelo.recent");

export const useRecent = list.use;

export function recordView(card: ProductCardData) {
  list.set([card, ...list.get().filter((x) => x.slug !== card.slug)].slice(0, MAX));
}
