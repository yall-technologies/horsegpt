"use server";
import { redirect } from "next/navigation";
import { db } from "@core/data/db";
import { dropFiles, keepFile } from "@core/data/keep-file";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, maybe, pick, say, text, ticked, typedButBad, words, type FormResult } from "@core/forms/read";
import { FIELD, keysOf, SEEN_BY, SEX } from "../config/limits";
import { loadKinds } from "../services/load-kinds";

/** Adds a pet, or changes its page. A pet that has passed on or gone to a new home keeps its page and stops its reminders. */
export async function savePet(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), name = text(f, "name", FIELD.name), was = text(f, "was_kind", FIELD.short), kind = pick(f, "pet_kind", [...await loadKinds(), ...(was ? [was] : [])]), seen = pick(f, "visibility", keysOf(SEEN_BY)), passed = day(f, "passed_on"), born = day(f, "born_on");
  if (!kind || !seen) return say(false, LOST);
  if (!name) return say(false, "Type the pet's name.");
  if (typedButBad(f, "born_on", born) || typedButBad(f, "passed_on", passed)) return say(false, "Pick a real day.");
  if (born && passed && passed < born) return say(false, "That day is before the pet was born.");
  const kept = await keepFile(f.get("photo"), "pets");
  if (kept.error) return say(false, kept.error);
  const old = text(f, "old_photo", FIELD.note), gone = ticked(f, "archived");
  const r = await saveRow("barnpets_animals", row, {
    ...(row ? {} : { owner_id: (await db()).userId }), name, pet_kind: kind, breed: words(f, "breed", FIELD.short), sex: maybe(f, "sex", keysOf(SEX)), born_on: born, color: words(f, "color", FIELD.short), about: words(f, "about", FIELD.about),
    farm_id: id(f, "farm_id"), visibility: seen, passed_on: passed, status: gone ? "archived" : "active", ...(kept.path && { photo_path: kept.path }),
  });
  if (!r.ok) { await dropFiles([kept.path]); return say(false, r.error); }
  if (kept.path) await dropFiles([old]);
  if (row && (passed || gone)) await (await db()).sb.from("barnpets_care").update({ closed_at: new Date().toISOString() }).eq("pet_id", row).is("closed_at", null).not("next_due_on", "is", null);
  if (!row) redirect(`/pets/${r.id}`);
  return after(r, "Saved.", "/pets", "/pets/[id]");
}
