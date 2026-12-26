import { ageText } from "@/lib/stock-use";
import { TEXT } from "../config/limits";
import type { Animal } from "../domain/types";
import { kindOf, sexOf } from "../domain/words";

/** The longest title the database keeps on an ad. */
export const AD_TITLE_MAX = 120;
// A title and a description made only from what is written down about the animals.
const SEXES: Record<string, string> = { steer: "steers", heifer: "heifers", cow: "cows", bull: "bulls", wether: "wethers", doe: "does", buck: "bucks", ewe: "ewes", ram: "rams", male: "males", female: "females" };
const KINDS: Record<string, [string, string]> = {
  cattle: ["head of cattle", "head of cattle"], goat: ["goat", "goats"], sheep: ["sheep", "sheep"], pig: ["pig", "pigs"], chicken: ["chicken", "chickens"], duck: ["duck", "ducks"],
  turkey: ["turkey", "turkeys"], llama: ["llama", "llamas"], alpaca: ["alpaca", "alpacas"], rabbit: ["rabbit", "rabbits"], dog: ["dog", "dogs"], cat: ["cat", "cats"],
};
const only = (values: (string | null)[]) => (values[0] && values.every((v) => v === values[0]) ? values[0] : null);
function counted(list: (string | null)[]) {
  const n = new Map<string, number>();
  for (const v of list) n.set(v ?? "not written down", (n.get(v ?? "not written down") ?? 0) + 1);
  return [...n].map(([word, count]) => `${count} ${word}`).join(", ");
}
function noun(rows: Animal[]) {
  const many = rows.length > 1, sex = only(rows.map((a) => a.sex)), kind = only(rows.map((a) => a.kind));
  if (sex && SEXES[sex]) return many ? SEXES[sex] : sex;
  const known = kind ? KINDS[kind] : undefined;
  return known ? known[many ? 1 : 0] : many ? "animals" : "animal";
}
export function sellTitle(rows: Animal[]) {
  return [rows.length, only(rows.map((a) => a.breed)), noun(rows)].filter(Boolean).join(" ").slice(0, AD_TITLE_MAX);
}
export function sellAbout(rows: Animal[], today: string) {
  const weighed = rows.flatMap((a) => (a.weight_lb ? [a.weight_lb] : []));
  const ages = rows.map((a) => ageText(a.born_on, today));
  const average = Math.round(weighed.reduce((s, w) => s + w, 0) / (weighed.length || 1));
  return [
    `${rows.length} head.`,
    `Kind: ${counted(rows.map((a) => kindOf(a) || null))}.`,
    rows.some((a) => a.sex) && `Sex: ${counted(rows.map((a) => sexOf(a)))}.`,
    weighed.length > 0 && `Average weight ${average} lb (${weighed.length} of ${rows.length} weighed).`,
    ages.some(Boolean) && `Age: ${counted(ages)}.`,
  ].filter(Boolean).join("\n").slice(0, TEXT.notes);
}
