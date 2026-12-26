export const KINDS = ["horse_sale", "horse_lease", "horse_share", "rehome", "stallion_service", "tack", "trailer", "property", "equipment"] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (v: unknown): v is Kind => typeof v === "string" && (KINDS as readonly string[]).includes(v);

export const KIND_LABEL: Record<Kind, string> = {
  horse_sale: "Horse for sale", horse_lease: "Horse for lease", horse_share: "Share board", rehome: "Rehome or adopt",
  stallion_service: "Stallion service", tack: "Tack", trailer: "Trailer", property: "Horse property", equipment: "Equipment",
};
// Cattle and hay are sold as equipment with a category, but browsing gives each its own heading
// (the database reads them the same way: horsegpt.listing_section).
export const SECTIONS = [...KINDS, "stock", "feed"] as const;
export type Section = (typeof SECTIONS)[number];
export const isSection = (v: unknown): v is Section => typeof v === "string" && (SECTIONS as readonly string[]).includes(v);
export const STOCK_CATEGORY = "Cattle and other stock";
export const FEED_CATEGORY = "Hay and feed";
export const SECTION_LABEL: Record<Section, string> = { ...KIND_LABEL, stock: "Cattle and stock", feed: "Hay and feed" };
export function sectionOf(kind: Kind, category?: unknown): Section {
  if (kind !== "equipment") return kind;
  return category === STOCK_CATEGORY ? "stock" : category === FEED_CATEGORY ? "feed" : "equipment";
}

// What the member picks on "Post an ad", in this order, with one plain line each. `section` is unique; a choice with a
// `category` posts as that kind with the category already filled in.
export type KindPick = { section: Section; kind: Kind; label: string; hint: string; category?: string };
const pick = (kind: Kind, hint: string): KindPick => ({ section: kind, kind, label: KIND_LABEL[kind], hint });
export const KIND_PICK: KindPick[] = [
  pick("horse_sale", "Sell a horse. You can start from one of your horses."),
  pick("horse_lease", "Lease a horse out by the month."),
  pick("horse_share", "Share a horse's board and riding days."),
  pick("rehome", "Find a good home. Adoption fee or free, no auction."),
  pick("stallion_service", "Offer breedings to your stallion."),
  pick("tack", "Saddles, bridles, pads, blankets."),
  pick("equipment", "Panels, feeders, arena and barn equipment."),
  { section: "stock", kind: "equipment", label: SECTION_LABEL.stock, hint: "Cattle, goats and other stock.", category: STOCK_CATEGORY },
  { section: "feed", kind: "equipment", label: SECTION_LABEL.feed, hint: "Hay, grain and feed.", category: FEED_CATEGORY },
  pick("trailer", "Stock, slant or living quarters trailers."),
  pick("property", "Barns, acreage and ranches."),
];

export const HORSE_KINDS: Kind[] = ["horse_sale", "horse_lease", "horse_share", "rehome", "stallion_service"];
export const isHorseKind = (k: Kind) => HORSE_KINDS.includes(k);
