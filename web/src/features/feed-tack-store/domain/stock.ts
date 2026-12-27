import type { Item, PlaceStock, Size } from "./types";

export type StockRow = Size & { low: boolean; main: number | null; at: { place: string; qty: number }[] };
/** What sits where. The main store holds what no other place does; under zero means a count is off. */
export function stockRows(sizes: Size[], stock: PlaceStock[], items: Item[], shopLow: number): StockRow[] {
  const low = new Map(items.map((i) => [i.product_id, i.low_at]));
  return sizes.map((s) => {
    const at = stock.filter((p) => p.variant_id === s.variant && p.qty > 0).map((p) => ({ place: p.place_id, qty: p.qty }));
    return { ...s, at, main: s.stock === null ? null : s.stock - at.reduce((n, p) => n + p.qty, 0), low: s.stock !== null && s.stock <= (low.get(s.product) ?? shopLow) };
  });
}
/** The low ones first, then by name. */
export const lowFirst = (rows: StockRow[]): StockRow[] => [...rows].sort((a, b) => Number(b.low) - Number(a.low) || a.title.localeCompare(b.title));
