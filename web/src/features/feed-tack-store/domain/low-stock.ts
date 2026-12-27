// Barn stock that is running low, matched to what the member's store sells.
export type LowItem = { id: string; name: string; unit: string | null; onHand: number; reorderDays: number; daysLeft: number | null };
export type BarnLink = { item_id: string; variant_id: string; qty: number };

/** Low means out, or fewer days left than the member's own reorder mark. */
export const isLow = (i: LowItem): boolean => i.onHand <= 0 || (i.daysLeft !== null && i.daysLeft <= i.reorderDays);
/** The soonest to run out first. */
export const lowItems = <T extends LowItem>(items: T[]): T[] => items.filter(isLow).sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));

export type ReadyLine = { variant: string; qty: number; title: string; item: string };
/** The low items the member matched to something the store sells, one line a product, and how many low ones aren't matched. */
export function readyLines(low: readonly Pick<LowItem, "id" | "name">[], links: readonly BarnLink[], sold: readonly { variant: string; title: string }[]): { lines: ReadyLine[]; loose: number } {
  const titles = new Map(sold.map((s) => [s.variant, s.title])), tied = new Map(links.map((l) => [l.item_id, l]));
  const ready = new Map<string, ReadyLine>();
  let loose = 0;
  for (const i of low) {
    const l = tied.get(i.id), title = l && titles.get(l.variant_id);
    if (!l || title === undefined) { loose += 1; continue; }
    const had = ready.get(l.variant_id);
    ready.set(l.variant_id, { variant: l.variant_id, title, qty: (had?.qty ?? 0) + l.qty, item: had ? `${had.item}, ${i.name}` : i.name });
  }
  return { lines: [...ready.values()], loose };
}
