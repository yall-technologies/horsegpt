// What the member reads right after saving a Coggins that says positive, on every screen that can save one. Never a plain "Saved":
// it says how the paper reads, to look at the paper, and to call the vet. Pure; tests/unit/coggins-saved.test.mjs.
import { longDate } from "./care-dates.ts";
import { isPositive } from "./vaccines.ts";

export const READS_POSITIVE = "It reads POSITIVE: call your vet now; a positive horse can't travel or show.";
export const LOOK_AT_PAPER = "Look at the paper. If this was saved wrong, take that record off.";

/** What a save says back. warn: it is saved, but it is never shown as good news. lines: the same message one sentence at a time, because the app looks up Spanish for one whole piece of text. */
export type Said = { message: string; warn?: true; lines?: string[] };
export type SavedWarning = { ok: true; message: string; warn: true; lines: string[] };

/** Is this a Coggins that says positive? `said` is the result picked on a form, or the member's own words. */
export const positiveCoggins = (kind: string, said: unknown): boolean => kind === "coggins" && isPositive(said);

export function savedWarning(...said: string[]): SavedWarning {
  const lines = said.filter(Boolean);
  return { ok: true, warn: true, message: lines.join(" "), lines };
}

export const positiveSaved = (horse: string, testedOn: string, ...more: string[]): SavedWarning =>
  savedWarning(`Saved: ${horse}'s Coggins, tested ${longDate(testedOn)}.`, READS_POSITIVE, LOOK_AT_PAPER, ...more);
