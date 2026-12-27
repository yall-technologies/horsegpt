// One contract in the library, and the boxes its form asks for.
export type FieldKind = "line" | "long" | "date" | "money" | "number" | "state";
export type PaperField = { key: string; label: string; type: FieldKind; required: boolean; hint?: string };
export type Template = {
  key: string; name: string; summary: string; kind: string; horse: "needed" | "either" | "none"; maker_role: string; other_role: string;
  fields: PaperField[]; body: string; enabled: boolean; attorney_ok_on: string | null;
};
export const TEMPLATE_COLUMNS = "key, name, summary, kind, horse, maker_role, other_role, fields, body, enabled, attorney_ok_on";
export type Facts = Readonly<Record<string, string>>;

const CENTS = 100;
/** What a saved value looks like in its box: cents go back to dollars. */
export function inBox(f: PaperField, facts: Facts): string {
  const v = facts[f.key] ?? "";
  if (f.type !== "money" || !/^\d+$/.test(v)) return v;
  const n = Number(v) / CENTS;
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}
