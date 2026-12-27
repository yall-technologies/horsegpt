"use server";
import { revalidatePath } from "next/cache";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { dayOrNull, numberIn, text, type FormResult } from "@features/travel-hauling/server";
import { addGroundNote } from "../data/ground-notes";
import { NOTE_KINDS, NOTE_MAX, readNote } from "../domain/ground-log";

export async function addNoteAction(_: FormResult, f: FormData): Promise<FormResult> {
  const row = readNote({
    kind: text(f, "kind"), day: dayOrNull(f, "day"), where: text(f, "where", NOTE_MAX.barn), note: text(f, "note", NOTE_MAX.note),
    inches: numberIn(f, "inches", 0, NOTE_MAX.inches, false),
  }, todayIn(await getTz()));
  if (typeof row === "string") return { ok: false, message: row };
  const r = await addGroundNote(row);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/weather");
  return { ok: true, id: r.id, message: `Added to your log: ${NOTE_KINDS[row.kind].toLowerCase()}.` };
}
