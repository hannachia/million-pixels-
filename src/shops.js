// The medina's shops for sale: the server builds the same map the browser draws
// (public/js/medina.js), so it knows which shops are for sale and the pixels of each.
// A shop is claimed whole, but for its walls: a listing fee, then the pixels in the largest
// rectangle inside it at the shop price, any others (of a shop not quite rectangular) lower. Single
// pixels and blocks are claimed anywhere else.
import { SHOP_CATEGORIES, getMedina } from '../public/js/medina.js';
import { config } from './config.js';

export { SHOP_CATEGORIES };

/** The map (built on first use, a couple of seconds; server.js builds it at startup). */
export const medina = () => getMedina();

/**
 * Shop `id` if it is for sale: { id, cells: [idx…] (its inside, in order), core, rest,
 * x, y, w, h (the box round its inside), amountCents }, or null.
 */
export function saleShop(id) {
  const sh = Number.isInteger(id) ? medina().saleShops().get(id) : null;
  return sh ? { ...sh, amountCents: shopPrice(sh) } : null;
}

/** What a shop for sale costs: its listing, its rectangle at the full price a pixel, the rest of it at the lower one. */
export const shopPrice = (sh) => config.shopBasePriceCents + sh.core.w * sh.core.h * config.shopPriceCents + sh.rest * config.shopExtraPriceCents;

let saleCells = null;
/** Is pixel idx part of a shop for sale (inside or walls)? Those are sold only with their shop, and their walls not at all. */
export function inSaleShop(idx) {
  if (!saleCells) {
    saleCells = new Set();
    for (const sh of medina().saleShops().values()) for (const i of [...sh.cells, ...sh.walls]) saleCells.add(i);
  }
  return saleCells.has(idx);
}
