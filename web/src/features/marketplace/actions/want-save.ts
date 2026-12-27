"use server";
import { isSection, parseFilters, alertFilters } from "@/lib/market/core";
import { change } from "../data/call";
import { id, say, text, TEXT, type FormResult } from "../domain/form";
import { after } from "../services/after";

const TITLE_MIN = 3;
const FIELDS = ["kind", "breed", "sex", "discipline", "state", "min", "max", "min_age", "max_age"];

/** Post a wanted ad, or change one of mine. Saving again also puts a finished one back up. */
export async function wantSaveAction(_: FormResult, f: FormData): Promise<FormResult> {
  const title = text(f, "title");
  if (title.length < TITLE_MIN) return say(false, "Say what you are looking for.");
  const filters = parseFilters(Object.fromEntries(FIELDS.map((k) => [k, text(f, k)])));
  if (text(f, "kind") && !isSection(text(f, "kind"))) return say(false, "Pick a section from the list.");
  const existing = id(f, "id");
  const r = await change("want_save", { p_id: existing, p: { title, body: text(f, "body", TEXT.body * 2), filters: alertFilters(filters) } });
  return after(r, existing ? "Your wanted ad is up to date." : "Your wanted ad is up.", "/market/wanted");
}
