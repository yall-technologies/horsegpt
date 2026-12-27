// What a store with a counter adds to its basket. Plain data, so the basket screen can hold it.
export type BasketArea = { id: string; name: string; fee: string; least: string | null; days: { day: string; words: string }[] };
export type BasketStore = { areas: BasketArea[]; account: { owed_cents: number; limit_cents: number | null } | null; failed: boolean };

/** How the buyer gets it: "pickup", "ship", or "zone:<id>" for an area the store drives to. */
const ZONE = "zone:";
export const zoneChoice = (id: string): string => `${ZONE}${id}`;
export const zoneIn = (get: string): string | null => (get.startsWith(ZONE) ? get.slice(ZONE.length) : null);
