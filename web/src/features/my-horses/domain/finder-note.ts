import { TEXT } from "../config/limits.ts";

export type FinderNote = { body: string; reach: string | null; place: string | null };
export type SavedNote = FinderNote & { id: string; created_at: string; is_new: boolean };

/** Reads what a person who scanned the tag typed. Only the note itself is needed. */
export function readFinderNote(form: FormData): { ok: true; values: FinderNote } | { ok: false; message: string } {
  const text = (key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);
  const body = text("body", TEXT.finderNote);
  if (!body) return { ok: false, message: "Write a short note first." };
  return { ok: true, values: { body, reach: text("reach", TEXT.reach) || null, place: text("place", TEXT.seenAt) || null } };
}
