export const KINDS = ["horse_sale", "horse_lease", "horse_share", "rehome", "stallion_service", "tack", "trailer", "property", "equipment"] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (v: unknown): v is Kind => typeof v === "string" && (KINDS as readonly string[]).includes(v);

export const KIND_LABEL: Record<Kind, string> = {
  horse_sale: "Horse for sale", horse_lease: "Horse for lease", horse_share: "Share board", rehome: "Rehome or adopt",
  stallion_service: "Stallion service", tack: "Tack", trailer: "Trailer", property: "Horse property", equipment: "Equipment",
};
// What the member picks on "Post an ad", in this order, with one plain line each.
export const KIND_PICK: { kind: Kind; hint: string }[] = [
  { kind: "horse_sale", hint: "Sell a horse. You can start from one of your horses." },
  { kind: "horse_lease", hint: "Lease a horse out by the month." },
  { kind: "horse_share", hint: "Share a horse's board and riding days." },
  { kind: "rehome", hint: "Find a good home. Adoption fee or free, no auction." },
  { kind: "stallion_service", hint: "Offer breedings to your stallion." },
  { kind: "tack", hint: "Saddles, bridles, pads, blankets." },
  { kind: "equipment", hint: "Panels, feeders, arena and barn equipment." },
  { kind: "trailer", hint: "Stock, slant or living quarters trailers." },
  { kind: "property", hint: "Barns, acreage and ranches." },
];

export const HORSE_KINDS: Kind[] = ["horse_sale", "horse_lease", "horse_share", "rehome", "stallion_service"];
export const isHorseKind = (k: Kind) => HORSE_KINDS.includes(k);
