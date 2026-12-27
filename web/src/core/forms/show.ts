// Saved numbers in the words and boxes a member reads.
const WHOLE = 0, CENTS = 2, HUNDRED = 100;
/** "$1,250" or "$1,250.50"; empty when nothing was saved. */
export function dollars(cents: number | string | null | undefined): string {
  if (cents === null || cents === undefined || cents === "") return "";
  const n = Number(cents) / HUNDRED;
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(n) ? WHOLE : CENTS });
}
/** The same number as a box holds it, so a saved price can be edited. */
export const dollarBox = (cents: number | string | null | undefined): string => (cents === null || cents === undefined ? "" : String(Number(cents) / HUNDRED));
export const box = (v: string | number | null | undefined): string => (v === null || v === undefined ? "" : String(v));
/** The facts that are there, with a dot between. */
export const facts = (...parts: (string | number | false | null | undefined)[]): string => parts.filter((p) => p !== null && p !== undefined && p !== false && p !== "").join(" · ");
/** "Property tax" from "property_tax". */
export const plain = (key: string): string => { const s = key.replace(/_/g, " "); return s.charAt(0).toUpperCase() + s.slice(1); };
/** A choice list an admin edits, "Dog;Cat;Goat". */
export const choices = (list: string): string[] => list.split(";").map((x) => x.trim()).filter(Boolean);
