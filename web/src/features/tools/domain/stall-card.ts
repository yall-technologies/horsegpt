// Stall card: the plain text that goes on the card and inside its QR code (so a phone can read it with no internet).
// Pure, unit-tested. Kept short: a QR code holds about 2,900 characters at most, and smaller codes scan better.

export type CardContact = { name: string; relation?: string | null; phone: string };
export type CardData = {
  callName: string; registeredName?: string | null; breed?: string | null; color?: string | null; sex?: string | null; foalYear?: number | null;
  contacts: CardContact[];
  vet?: { name: string; business?: string | null; phone?: string | null; afterHours?: string | null } | null;
  feeding: string[]; medications: string[]; notes?: string | null;
};

export const QR_TEXT_LIMIT = 1200;

/** What the QR code holds: the card's own text (reads with no signal), the horse's page (always up to date, members only), or no code. */
export const QR_CHOICES = ["text", "page", "none"] as const;
export type StallCardChoices = { contactIds: string[]; vetId: string | null; notes: string; showFeeding: boolean; showMedications: boolean; qr: (typeof QR_CHOICES)[number] };
export const CARD_MOST = { contacts: 20, notes: 300, contactsToStart: 3 };
/** A card nobody has changed yet: the first contacts, this horse's vet, everything shown. */
export const firstChoices = (contactIds: string[], vetId: string | null): StallCardChoices =>
  ({ contactIds: contactIds.slice(0, CARD_MOST.contactsToStart), vetId, notes: "", showFeeding: true, showMedications: true, qr: "text" });

export type CardHorse = Pick<CardData, "callName" | "registeredName" | "breed" | "color" | "sex" | "foalYear">;
/** Everything a member can pick from for one horse's card. */
export type CardSource = {
  horse: CardHorse; contacts: (CardContact & { id: string })[]; vets: (NonNullable<CardData["vet"]> & { id: string })[];
  feeding: string[]; medications: string[];
};

/** The choices without contacts or a vet that have since been removed. */
export function knownChoices(c: StallCardChoices, src: CardSource): StallCardChoices {
  return {
    ...c, contactIds: c.contactIds.filter((id) => src.contacts.some((x) => x.id === id)),
    vetId: src.vets.some((v) => v.id === c.vetId) ? c.vetId : null,
  };
}
/** What a horse's card starts from: the saved card, else the first choices. */
export function startChoices(saved: StallCardChoices | null, src: CardSource): StallCardChoices {
  return knownChoices(saved ?? firstChoices(src.contacts.map((c) => c.id), src.vets[0]?.id ?? null), src);
}
/** Choices an older version kept only on the phone ({picked, vetId, notes}). Null when there is nothing to take over. */
export function phoneChoices(raw: string | null, base: StallCardChoices): StallCardChoices | null {
  let old: unknown;
  try { old = JSON.parse(raw ?? "null"); } catch { return null; }
  if (!old || typeof old !== "object") return null;
  const { picked, vetId, notes } = old as { picked?: unknown; vetId?: unknown; notes?: unknown };
  return {
    ...base,
    contactIds: Array.isArray(picked) ? picked.filter((p): p is string => typeof p === "string") : base.contactIds,
    vetId: typeof vetId === "string" ? vetId || null : base.vetId,
    notes: typeof notes === "string" ? notes.slice(0, CARD_MOST.notes) : base.notes,
  };
}
export function sameChoices(a: StallCardChoices, b: StallCardChoices): boolean {
  const plain = (c: StallCardChoices) => JSON.stringify([[...c.contactIds].sort(), c.vetId, c.notes.trim(), c.showFeeding, c.showMedications, c.qr]);
  return plain(a) === plain(b);
}
/** The card as chosen. */
export function buildCard(src: CardSource, c: StallCardChoices): CardData {
  const vet = src.vets.find((v) => v.id === c.vetId);
  return {
    ...src.horse,
    contacts: src.contacts.filter((x) => c.contactIds.includes(x.id)),
    vet: vet ? { name: vet.name, business: vet.business, phone: vet.phone, afterHours: vet.afterHours } : null,
    feeding: c.showFeeding ? src.feeding : [], medications: c.showMedications ? src.medications : [], notes: c.notes,
  };
}
/** What the card's QR code holds, or null for no code. `on` is the Admin switch for QR codes on stall cards. */
export function qrValue(c: StallCardChoices, card: CardData, pageUrl: string, on: boolean): string | null {
  if (!on || c.qr === "none") return null;
  return c.qr === "page" ? pageUrl || null : cardText(card);
}

/** Ends the QR text when the whole card doesn't fit in it. */
const LEFT_OUT = "NOT EVERYTHING FITS IN THIS CODE. Read the printed card for the rest.";

/** The card in the order that matters most to somebody standing at the stall: what is cut off first comes last. */
function cardLines(d: CardData): string[] {
  const about = [d.color, d.breed, d.sex, d.foalYear ? `foaled ${d.foalYear}` : null].filter(Boolean).join(", ");
  // A heading stays on the same line group as its first entry, so it is never left standing alone.
  const list = (heading: string, items: string[]) => items.map((x, i) => (i ? `- ${x}` : `${heading}:\n- ${x}`));
  const v = d.vet;
  return [
    `HORSE: ${d.callName}${d.registeredName && d.registeredName !== d.callName ? ` (${d.registeredName})` : ""}`,
    ...(about ? [about] : []),
    ...(d.notes?.trim() ? [`ALLERGIES / NOTES: ${d.notes.trim()}`] : []),
    ...list("MEDICATIONS", d.medications),
    ...list("IN AN EMERGENCY CALL", d.contacts.map((c) => `${c.name}${c.relation ? ` (${c.relation})` : ""}: ${c.phone}`)),
    ...(v ? [`VET: ${v.name}${v.business ? `, ${v.business}` : ""}${v.phone ? ` ${v.phone}` : ""}${v.afterHours ? `; after hours ${v.afterHours}` : ""}`] : []),
    ...list("FEEDING", d.feeding),
  ];
}
/** True when the QR text can't hold the whole card. */
export const isCardCut = (d: CardData) => cardLines(d).join("\n").length > QR_TEXT_LIMIT;

/** The card as text, only ever cut between lines (never inside a dose or a phone number), and it says so when it is. */
export function cardText(d: CardData): string {
  const lines = cardLines(d);
  if (!isCardCut(d)) return lines.join("\n");
  const kept: string[] = [];
  let left = QR_TEXT_LIMIT - LEFT_OUT.length;
  for (const line of lines) {
    left -= line.length + 1;
    if (left < 0) break;
    kept.push(line);
  }
  return [...kept, LEFT_OUT].join("\n");
}

/** "Strategy 2 lb" or "Hay 2 flakes (soaked)". */
export function feedLine(i: { feedingTime: string; product: string; amount?: number | null; unit?: string | null; soaked?: boolean }) {
  const amt = i.amount != null ? ` ${Number(i.amount)}${i.unit ? ` ${i.unit}` : ""}` : "";
  const when = i.feedingTime ? (i.feedingTime[0] ?? "").toUpperCase() + i.feedingTime.slice(1) : "";
  return `${when}: ${i.product}${amt}${i.soaked ? " (soaked)" : ""}`;
}
const ROUTE: Record<string, string> = {
  oral: "by mouth", im: "in the muscle", iv: "in the vein", sq: "under the skin", topical: "on the skin", joint: "in the joint", eye: "in the eye",
};
const HOURS = { day: 24, half: 12 };
export function medLine(m: { drug: string; dose?: number | null; doseUnit?: string | null; route?: string | null; everyHours: number; endsOn?: string | null }) {
  const dose = m.dose != null ? ` ${Number(m.dose)}${m.doseUnit ? ` ${m.doseUnit}` : ""}` : "";
  const every = m.everyHours === HOURS.day ? "once a day" : m.everyHours === HOURS.half ? "twice a day" : `every ${m.everyHours} h`;
  return `${m.drug}${dose}${m.route && m.route !== "other" ? ` ${ROUTE[m.route] ?? m.route}` : ""}, ${every}${m.endsOn ? ` until ${m.endsOn}` : ""}`;
}
