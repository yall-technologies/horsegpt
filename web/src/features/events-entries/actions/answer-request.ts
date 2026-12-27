"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import { forgetMyEntries } from "@/lib/data/events";
import { change } from "../data/call";
import { after } from "../services/after";
import { entryPages, id, LOST, say, slug, TEXT, text, type FormResult } from "../domain/form";
import { answeredWords } from "../domain/requests";

/** One answer for everyone: taking it back, the person an entry is handed to, and the office (which sends the event's id). */
export async function answerRequestAction(_: FormResult, f: FormData): Promise<FormResult> {
  const request = id(f, "id"), yes = text(f, "yes"), event = id(f, "event"), page = slug(f);
  if (!request) return say(false, LOST);
  if (yes !== "1" && yes !== "0") return say(false, "Pick yes or no.");
  const age = text(f, "rider_age");
  if (age && !/^\d{1,3}$/.test(age)) return say(false, "Type the rider's age as a number.");
  const animal = id(f, "horse");
  const r = await change<string>("entry_request_answer", { p_id: request, p_yes: yes === "1", p: {
    animal_id: animal, horse_name: animal ? "" : text(f, "horse_name"), reg_number: text(f, "reg_number", TEXT.short), rider_name: text(f, "rider_name"),
    rider_age: age, agreed: f.get("agree") === "1", note: text(f, "note", TEXT.long),
  } });
  if (r.ok) {
    forgetMyEntries((await db()).userId);
    if (event) revalidatePath(`/producer/events/${event}`, "layout");
  }
  return after(r, answeredWords(r.ok ? r.id : ""), ...(page ? entryPages(page) : []));
}
