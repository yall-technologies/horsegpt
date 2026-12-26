import type { ReadField } from "./fields-from-read.ts";

// The lines a kind of paper has (horsegpt.format_profiles, edited in Admin) and what its own form reader found for them.
export type FormLine = { grp: string; field: string; label?: string };
export type FormReading = { field: string; value: string; confidence: number | null; quote: string };

// The first read already covers the horse, its family, the people and the results. These are what it leaves out.
const OWN = /^(care|membership|money)\./;
const MAX_ENTRIES = 30;

export const ownLines = (all: FormLine[]): FormLine[] => all.filter((l) => OWN.test(l.field));

/** "care.shots[]" can come back several times. Each one is kept as a line of its own: care.shots[1], care.shots[2]. */
const entryName = (field: string, n: number) => field.replace("[]", `[${n}]`);
const groupOf = (l: FormLine): ReadField["grp"] => (l.field.startsWith("care.") && l.grp === "people" ? "care" : l.grp) as ReadField["grp"];

/** Every line the kind has, filled from the reading. One nobody could read stays blank for the member to type. */
export function linesFromForm(form: FormLine[], reading: FormReading[]): ReadField[] {
  return ownLines(form).flatMap((l): ReadField[] => {
    const many = l.field.endsWith("[]");
    const found = reading.filter((r) => r.field === l.field && r.value.trim()).slice(0, many ? MAX_ENTRIES : 1);
    const base = { grp: groupOf(l), label: l.label ?? "" };
    if (!found.length) return [{ ...base, field: many ? entryName(l.field, 1) : l.field, value: null, unknown: true, confidence: null }];
    return found.map((r, i) => ({ ...base, field: many ? entryName(l.field, i + 1) : l.field, value: r.value.trim(), confidence: r.confidence, quote: r.quote }));
  });
}

/** The list as the AI is given it. */
export const formForPrompt = (form: FormLine[]): string => ownLines(form).map((l) => `- ${l.field}${l.label ? `: ${l.label}` : ""}`).join("\n");
