"use server";
import { revalidatePath } from "next/cache";
import { addDays, isYmd, todayIn } from "@/lib/care-dates";
import { addCareRecord } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { JOURNAL_TEXT, NAME_TEXT } from "../domain/text-limits";

// Horse journal: a dated note on one horse. Saved as a care note (care_note_add), so it also shows on the horse's care page.
export type JournalResult = { ok: boolean; message: string } | null;

export async function addJournalAction(_: JournalResult, f: FormData): Promise<JournalResult> {
  try {
    const animal = String(f.get("animal") ?? "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(animal)) return { ok: false, message: "This horse can't take notes. Add it to your horses first." };
    const body = String(f.get("body") ?? "").trim().slice(0, JOURNAL_TEXT);
    if (body.length < 2) return { ok: false, message: "Write the note first." };
    const today = todayIn(await getTz());
    const date = String(f.get("date") ?? "").trim() || today;
    if (!isYmd(date) || date > addDays(today, 1)) return { ok: false, message: "Pick the day it happened. It can't be in the future." };
    const title = String(f.get("title") ?? "").trim().slice(0, NAME_TEXT);
    const r = await addCareRecord({ animalId: animal, area: "health", kind: "note", title, date, details: { findings: body } });
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath(`/horses/a-${animal}`);
    revalidatePath(`/care/${animal}`);
    return { ok: true, message: "Saved to the journal." };
  } catch {
    return { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again." };
  }
}
