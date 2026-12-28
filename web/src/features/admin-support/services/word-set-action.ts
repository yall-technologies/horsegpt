"use server";
import type { FormState } from "../components/reason-form";
import { adminReason } from "./admin-reason";
import { staffSave } from "./staff-save";

const MIN_WORDS = 2;
const MAX_WORDS = 80;
// Punctuation alone would match almost every post, so a letter or number is required.
const HAS_LETTER = /[\p{L}\p{N}]/u;
const DONE: Record<string, string> = {
  stop: "Saved. A post with these words is stopped.",
  flag: "Saved. A post with these words is flagged for staff.",
  remove: "Saved. Taken off the list.",
};

export async function wordSetAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const words = String(f.get("words") ?? "").trim();
  const does = String(f.get("action") ?? "");
  const done = DONE[does];
  if (!done) return { error: "Reload the page and try again." };
  if (words.length < MIN_WORDS || words.length > MAX_WORDS || !HAS_LETTER.test(words)) return { error: "Type a word or short phrase of 2 to 80 letters." };
  return staffSave("admin_word_set", { p_words: words, p_does: does, p_reason: r.reason }, { path: "/admin/words", done });
}
