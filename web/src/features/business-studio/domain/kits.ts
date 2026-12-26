export type SheetSize = "flyer" | "stall" | "table" | "trailer";
export const SHEETS: Record<SheetSize, { name: string; words: string }> = {
  flyer: { name: "Flyer", words: "For a feed store wall or a show board" },
  stall: { name: "Stall card", words: "For a stall front or a gate" },
  table: { name: "Table tent", words: "Fold it in the middle and stand it on a counter" },
  trailer: { name: "Trailer sign", words: "Big enough to read from a few steps away" },
};
export type KitTier = "starter" | "barn" | "ranch" | "circuit";
/** What each kit prints. */
export const KITS: Record<KitTier, { name: string; sheets: readonly SheetSize[] }> = {
  starter: { name: "Starter: one flyer", sheets: ["flyer"] },
  barn: { name: "Barn: flyer and stall card", sheets: ["flyer", "stall"] },
  ranch: { name: "Ranch: flyer, stall card and trailer sign", sheets: ["flyer", "stall", "trailer"] },
  circuit: { name: "Circuit: all four, for the road", sheets: ["flyer", "stall", "trailer", "table"] },
};
export const isTier = (v: string): v is KitTier => Object.hasOwn(KITS, v);
export const KIT_CHOICES = Object.entries(KITS).map(([code, k]) => ({ code, name: k.name }));
export const scanPath = (code: string): string => `/q/${code}`;
