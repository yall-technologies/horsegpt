"use server";
import { redirect } from "next/navigation";
import { dropFiles } from "@core/data/keep-file";
import { after, dropRow } from "@core/data/rows";
import { id, LOST, say, text, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

const TABLES = { pet: "barnpets_animals", care: "barnpets_care", sit: "barnpets_sits" } as const;
/** Removes one saved row. A pet takes its care, its private notes and its photo with it. */
export async function removePetRow(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), what = String(f.get("what") ?? "");
  if (!row || !Object.hasOwn(TABLES, what)) return say(false, LOST);
  const r = await dropRow(TABLES[what as keyof typeof TABLES], row);
  if (r.ok && what === "pet") { await dropFiles([text(f, "photo", FIELD.note)]); redirect("/pets"); }
  return after(r, "Removed.", "/pets", "/pets/[id]", "/pets/sitting");
}
