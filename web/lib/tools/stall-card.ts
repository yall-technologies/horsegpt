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

export function cardText(d: CardData): string {
  const lines: string[] = [];
  lines.push(`HORSE: ${d.callName}${d.registeredName && d.registeredName !== d.callName ? ` (${d.registeredName})` : ""}`);
  const about = [d.color, d.breed, d.sex, d.foalYear ? `foaled ${d.foalYear}` : null].filter(Boolean).join(", ");
  if (about) lines.push(about);
  if (d.contacts.length) {
    lines.push("IN AN EMERGENCY CALL:");
    for (const c of d.contacts) lines.push(`- ${c.name}${c.relation ? ` (${c.relation})` : ""}: ${c.phone}`);
  }
  if (d.vet) {
    const v = d.vet;
    lines.push(`VET: ${v.name}${v.business ? `, ${v.business}` : ""}${v.phone ? ` ${v.phone}` : ""}${v.afterHours ? `; after hours ${v.afterHours}` : ""}`);
  }
  if (d.feeding.length) { lines.push("FEEDING:"); for (const f of d.feeding) lines.push(`- ${f}`); }
  if (d.medications.length) { lines.push("MEDICATIONS:"); for (const m of d.medications) lines.push(`- ${m}`); }
  if (d.notes?.trim()) lines.push(`ALLERGIES / NOTES: ${d.notes.trim()}`);
  const text = lines.join("\n");
  return text.length > QR_TEXT_LIMIT ? `${text.slice(0, QR_TEXT_LIMIT - 1)}…` : text;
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
export function medLine(m: { drug: string; dose?: number | null; doseUnit?: string | null; route?: string | null; everyHours: number; endsOn?: string | null }) {
  const dose = m.dose != null ? ` ${Number(m.dose)}${m.doseUnit ? ` ${m.doseUnit}` : ""}` : "";
  const every = m.everyHours === 24 ? "once a day" : m.everyHours === 12 ? "twice a day" : `every ${m.everyHours} h`;
  return `${m.drug}${dose}${m.route && m.route !== "other" ? ` ${ROUTE[m.route] ?? m.route}` : ""}, ${every}${m.endsOn ? ` until ${m.endsOn}` : ""}`;
}
