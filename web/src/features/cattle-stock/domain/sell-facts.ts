import { ageText } from "../../../../lib/stock-use.ts";
import { TEXT } from "../config/limits.ts";
import type { Animal } from "./types.ts";
import { kindOf, sexOf } from "./words.ts";

/** The longest title the database keeps on an ad. */
export const AD_TITLE_MAX = 120;
// A title and a description made only from what is written down about the animals.
const SEXES: Record<string, string> = { steer: "steers", heifer: "heifers", cow: "cows", bull: "bulls", wether: "wethers", doe: "does", buck: "bucks", ewe: "ewes", ram: "rams", male: "males", female: "females" };
const KINDS: Record<string, [string, string]> = {
  cattle: ["head of cattle", "head of cattle"], goat: ["goat", "goats"], sheep: ["sheep", "sheep"], pig: ["pig", "pigs"], chicken: ["chicken", "chickens"], duck: ["duck", "ducks"],
  turkey: ["turkey", "turkeys"], llama: ["llama", "llamas"], alpaca: ["alpaca", "alpacas"], rabbit: ["rabbit", "rabbits"], dog: ["dog", "dogs"], cat: ["cat", "cats"],
};
const only = (values: (string | null)[]) => (values[0] && values.every((v) => v === values[0]) ? values[0] : null);
function noun(rows: Animal[]) {
  const many = rows.length > 1, sex = only(rows.map((a) => a.sex)), kind = only(rows.map((a) => a.kind));
  if (sex && SEXES[sex]) return many ? SEXES[sex] : sex;
  const known = kind ? KINDS[kind] : undefined;
  if (known) return known[many ? 1 : 0];
  return only(rows.map((a) => a.kind_other)) ?? (many ? "animals" : "animal");
}
/** "3 steers, 2 cows": each kind and sex counted on its own. */
function mix(rows: Animal[]) {
  const groups = new Map<string, Animal[]>();
  for (const a of rows) { const key = `${kindOf(a)}|${sexOf(a)}`; groups.set(key, [...(groups.get(key) ?? []), a]); }
  return [...groups.values()].map((g) => `${g.length} ${noun(g)}`).join(", ");
}
/** "Age: 8 months to 1 year", youngest first, from the birth days written down. */
function ageLine(rows: Animal[], today: string) {
  const born = rows.flatMap((a) => (a.born_on ? [a.born_on] : [])).sort();
  const oldest = ageText(born[0], today), youngest = ageText(born.at(-1), today);
  if (!oldest || !youngest) return null;
  return `Age: ${youngest === oldest ? oldest : `${youngest} to ${oldest}`}${born.length < rows.length ? ` (${born.length} of ${rows.length} written down)` : ""}.`;
}
export function sellTitle(rows: Animal[]) {
  return [rows.length, only(rows.map((a) => a.breed)), noun(rows)].filter(Boolean).join(" ").slice(0, AD_TITLE_MAX);
}
export function sellAbout(rows: Animal[], today: string) {
  const weighed = rows.flatMap((a) => (a.weight_lb ? [a.weight_lb] : []));
  const average = Math.round(weighed.reduce((s, w) => s + w, 0) / (weighed.length || 1)).toLocaleString("en-US");
  return [
    `${mix(rows)}.`,
    weighed.length > 0 && `Average weight ${average} lb${weighed.length < rows.length ? ` (${weighed.length} of ${rows.length} weighed)` : ""}.`,
    ageLine(rows, today),
  ].filter(Boolean).join("\n").slice(0, TEXT.notes);
}
