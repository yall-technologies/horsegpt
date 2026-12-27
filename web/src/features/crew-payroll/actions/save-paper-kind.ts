"use server";
import { pick, say, text, ticked, whole, words, type FormResult } from "@core/forms/read";
import { FIELD, keysOf, PAPER_WHO } from "../config/limits";
import { adminDoor } from "../services/admin-door";

/** Adds a paper to the list, or changes one. A new one gets its key from its name. */
export async function savePaperKind(_: FormResult, f: FormData): Promise<FormResult> {
  const label = text(f, "label", FIELD.name), who = pick(f, "who", keysOf(PAPER_WHO)), link = text(f, "source_url", FIELD.answer);
  const key = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, FIELD.key).replace(/^_|_$/g, "");
  if (!who || key.length < 2) return say(false, "Type the name of the paper.");
  if (link && !link.startsWith("https://")) return say(false, "The link has to start with https.");
  return adminDoor("admin_crew_paper_kind", f, { paper_key: key, label, help: words(f, "help", FIELD.help), who, keep_words: words(f, "keep_words", FIELD.name), source_url: link || null, sort_order: whole(f, "sort_order"), active: ticked(f, "active") });
}
