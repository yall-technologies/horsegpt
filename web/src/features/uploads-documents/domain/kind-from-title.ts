// The first read only knows a few broad kinds. The printed title says the rest. First match wins, so the order matters.
const BY_TITLE: readonly (readonly [RegExp, string])[] = [
  [/coggins|\beia\b|equine infectious/i, "coggins"],
  [/bill of sale/i, "bill_of_sale"],
  [/farrier|horse ?shoe/i, "farrier_note"],
  [/member(ship)?\b.*(card|number|renewal)|membership/i, "membership_card"],
  [/\bdna\b|genetic|panel test/i, "dna_report"],
  [/breed(ing|er'?s) certificate|stallion report/i, "breeding_certificate"],
  [/nomination/i, "nomination_receipt"],
  [/draw sheet|order of go|start list/i, "draw_sheet"],
  [/standings/i, "standings"],
  [/flyer|premium list|entry form/i, "event_flyer"],
];
const BILL = /invoice|statement|receipt|\bbill\b/i;

/** Null when the title doesn't say. `health` is true for a paper the reader called a health paper. */
export function kindFromTitle(title: string, health: boolean): string | null {
  const hit = BY_TITLE.find(([words]) => words.test(title));
  if (hit) return hit[1];
  if (BILL.test(title)) return health || /vet|clinic|equine/i.test(title) ? "vet_bill" : "receipt_invoice";
  return null;
}
