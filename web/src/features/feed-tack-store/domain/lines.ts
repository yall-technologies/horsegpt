import type { Size, Zone } from "./types";

export type Line = { variant: string; qty: number };
/** An area a member can pick, with the days left out that the form doesn't need. */
export type Area = Pick<Zone, "id" | "name" | "fee_cents" | "min_cents">;

/** One row a product. The same product twice is added up; a row with nothing picked or no whole number is left out. */
export function tidyLines(rows: readonly { variant: string; qty: string | number }[]): Line[] {
  const sum = new Map<string, number>();
  for (const r of rows) {
    const qty = Number(r.qty);
    if (r.variant && Number.isInteger(qty) && qty > 0) sum.set(r.variant, (sum.get(r.variant) ?? 0) + qty);
  }
  return [...sum].map(([variant, qty]) => ({ variant, qty }));
}
/** "2 × Senior feed (50 lb), 1 × Salt block". Something no longer sold says so. */
export function lineWords(lines: readonly Line[], sizes: readonly Pick<Size, "variant" | "title">[]): string {
  const name = new Map(sizes.map((s) => [s.variant, s.title]));
  return lines.map((l) => `${l.qty} × ${name.get(l.variant) ?? "something no longer sold"}`).join(", ");
}
