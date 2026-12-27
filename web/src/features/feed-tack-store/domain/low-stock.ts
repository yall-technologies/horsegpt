// Barn stock that is running low, matched to what the member's store sells.
export type LowItem = { id: string; name: string; unit: string | null; onHand: number; reorderDays: number; daysLeft: number | null };
export type BarnLink = { item_id: string; variant_id: string; qty: number };

/** Low means out, or fewer days left than the member's own reorder mark. */
export const isLow = (i: LowItem): boolean => i.onHand <= 0 || (i.daysLeft !== null && i.daysLeft <= i.reorderDays);
/** The soonest to run out first. */
export const lowItems = <T extends LowItem>(items: T[]): T[] => items.filter(isLow).sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
