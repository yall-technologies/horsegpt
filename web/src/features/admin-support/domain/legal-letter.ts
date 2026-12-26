// Legal letters from the public forms: kinds, statuses and the sent fields, all in plain words.
export type Choices = Record<string, Record<string, string>>;
export type LetterField = { key: string; label: string; value: string; href: string | null };

const KIND: Record<string, string> = {
  privacy: "Privacy or data request", copyright: "Copyright notice", correction: "Record correction", parent: "Parent account request",
};
const STATUS: Record<string, string> = {
  new: "New", confirmed: "Email confirmed", in_review: "In review", done: "Done", refused: "Refused", spam: "Spam",
};
const FIELD: Record<string, string> = {
  name: "Name", type: "What they picked", page: "Page or link", details: "Details", relation: "How they're connected",
  proof: "Proof link", work: "Work they say was copied", address: "Mailing address", phone: "Phone", signature: "Signed as",
  good_faith: "Ticked the good-faith statement", accurate: "Ticked the accuracy statement", child_first_name: "Child's first name",
  state: "State", guardian: "Says they are the parent or guardian", consent: "Gave consent",
};
const LINK = /^(https?:\/\/\S+|\/(?!\/)\S*)$/i;

export function humanWords(code: string): string {
  const words = code.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim().toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Other";
}
export const letterKind = (kind: string) => KIND[kind] ?? humanWords(kind);
export const letterStatus = (status: string) => STATUS[status] ?? humanWords(status);

function say(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v)) return v.map(say).filter(Boolean).join(", ");
  if (typeof v === "object") return Object.entries(v).map(([k, x]) => [humanWords(k), say(x)]).filter(([, x]) => x).map((p) => p.join(": ")).join("; ");
  return String(v).trim();
}

/** `choices` turns a picked code back into the words the sender saw, per field: { type: {...}, relation: {...} }. */
export function letterFields(payload: unknown, choices: Choices = {}): LetterField[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [];
  const order = Object.keys(FIELD);
  const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
  return Object.entries(payload)
    .sort(([a], [b]) => rank(a) - rank(b))
    .flatMap(([key, raw]) => {
      const text = say(raw);
      if (!text) return [];
      const value = choices[key]?.[text] ?? text;
      return [{ key, label: FIELD[key] ?? humanWords(key), value, href: LINK.test(value) ? value : null }];
    });
}
