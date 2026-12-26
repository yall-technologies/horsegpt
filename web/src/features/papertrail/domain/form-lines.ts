import { PAPER_FORM } from "../config/limits.ts";

export const GROUPS = [
  ["document", "Document"], ["horse", "Horse"], ["pedigree", "Pedigree"], ["people", "People"], ["results", "Results"],
  ["dates", "Dates"], ["care", "Care"], ["money", "Money"], ["membership", "Membership"], ["event", "Event"], ["other", "Other"],
] as const;

export type FormLine = { grp: string; field: string; label?: string };

const CODE = /^[a-z0-9_.\[\]-]{1,120}$/;

/** What is wrong with a kind of paper, in plain words, or null when it can be saved. The database checks again. */
export function checkPaperForm(name: string, lines: readonly FormLine[]): string | null {
  const length = name.trim().length;
  if (length < PAPER_FORM.nameMin || length > PAPER_FORM.name) return "Give this kind of paper a name.";
  if (lines.length === 0) return "Add at least one line.";
  if (lines.length > PAPER_FORM.lines) return "There are too many lines. Remove some.";
  if (lines.some((l) => !CODE.test(l.field))) return "Each code needs small letters, numbers, dots, dashes, underscores or square brackets, with no spaces.";
  if (new Set(lines.map((l) => l.field)).size !== lines.length) return "The same code is in the list twice.";
  if (lines.some((l) => !GROUPS.some(([value]) => value === l.grp))) return "Pick a group for each line.";
  return null;
}

/** The lines as sent from the screen, or null when they are not a list of lines. */
export function parseLines(raw: string): FormLine[] | null {
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return null;
    return list.map((item: unknown) => {
      const { grp, field, label } = (item ?? {}) as Record<string, unknown>;
      const words = typeof label === "string" ? label.trim().slice(0, PAPER_FORM.words) : "";
      return { grp: String(grp ?? ""), field: String(field ?? "").trim(), ...(words ? { label: words } : {}) };
    });
  } catch {
    return null;
  }
}
