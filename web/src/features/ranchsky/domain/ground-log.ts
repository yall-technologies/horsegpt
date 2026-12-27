// The ground log: what fell, how the footing and pasture are, and on which day. No server imports (unit-tested).
export const NOTE_KINDS = {
  ground: "Ground or footing", rain: "Rain", snow: "Snow or ice", pasture: "Pasture", hay: "Hay", storm: "Storm", water: "Water", other: "Something else",
} as const;
export type NoteKind = keyof typeof NOTE_KINDS;
export const NOTE_MAX = { barn: 80, note: 500, inches: 60 } as const;

export type GroundNote = { id: string; kind: NoteKind; day: string; where: string | null; note: string; inches: number | null };
export type NoteInput = { kind: string; day: string | null; where: string; note: string; inches: number | null | "bad" };
export type NoteRow = { kind: NoteKind; noted_on: string; barn_label: string | null; note: string; rain_in: number | null };

const HUNDREDTHS = 100;
const cents = (n: number) => Math.round(n * HUNDREDTHS) / HUNDREDTHS;
export const isNoteKind = (s: string): s is NoteKind => Object.hasOwn(NOTE_KINDS, s);

/** What to save, or why it can't be saved in words the form shows. A rain line needs no words of its own. */
export function readNote(x: NoteInput, today: string): NoteRow | string {
  if (!isNoteKind(x.kind)) return "Pick what this is about.";
  if (!x.day) return "Pick the day.";
  if (x.day > today) return "Pick today or a day before it.";
  if (x.inches === "bad") return `Inches is a number from 0 to ${NOTE_MAX.inches}, for example 0.75.`;
  if (!x.note && x.inches === null) return "Write a note, or type how many inches fell.";
  const inches = x.inches === null ? null : cents(x.inches);
  return { kind: x.kind, noted_on: x.day, barn_label: x.where || null, note: x.note || `${inches} in`, rain_in: inches };
}

/** Inches of rain written down this month and this year. Snow is left out: an inch of snow isn't an inch of rain. */
export function rainTotals(lines: { day: string; inches: number }[], today: string): { month: number; year: number } {
  const year = today.slice(0, "2026".length), month = today.slice(0, "2026-01".length);
  const sum = (start: string) => cents(lines.filter((l) => l.day.startsWith(start)).reduce((n, l) => n + l.inches, 0));
  return { month: sum(month), year: sum(year) };
}
