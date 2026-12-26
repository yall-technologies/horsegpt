import { readHorse, secondCopy, type HorseValues, type Owned } from "./horse-form.ts";

export const COLUMNS = ["name", "barn_name", "breed", "sex", "color", "foal_year"] as const;
export type LineRead = { line: number; text: string; values: HorseValues | null; problem: string | null };

/** One horse a line, boxes split by a tab (pasted from a spreadsheet) or a comma. Every line goes through the same reader as the one-horse form. */
export function readMany(typed: string, today: string, owned: Owned[]): LineRead[] {
  const seen = [...owned];
  return typed.split(/\r?\n/).map((text, i) => ({ text: text.trim(), line: i + 1 })).filter((l) => l.text).map(({ text, line }) => {
    const boxes = text.split(text.includes("\t") ? "\t" : ",");
    const form = new FormData();
    COLUMNS.forEach((key, i) => form.set(key, boxes[i]?.trim() ?? ""));
    const read = readHorse(form, today);
    const problem = read.ok ? secondCopy(seen, read.values) : read.error;
    if (read.ok) seen.push({ id: `line-${line}`, name: read.values.name, barn_name: read.values.barn_name });
    return { line, text, values: read.ok ? read.values : null, problem };
  });
}
