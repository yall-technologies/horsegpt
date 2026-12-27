"use server";
import { getTz } from "@core/config/tz";
import { after, saveRow } from "@core/data/rows";
import { cents, day, id, LOST, say, text, typedButBad, whole, type FormResult } from "@core/forms/read";
import { DAYS_MOST, FIELD } from "../config/limits";

export async function saveChore(_: FormResult, f: FormData): Promise<FormResult> {
  const place = id(f, "place_id"), title = text(f, "title", FIELD.title), due = day(f, "due_on"), every = whole(f, "every_days"), pays = cents(f, "allowance"), who = id(f, "person_id");
  if (!place) return say(false, LOST);
  if (!title) return say(false, "Say what needs doing.");
  if (!due) return say(false, "Pick a real day.");
  if (typedButBad(f, "every_days", every) || (every !== null && (every < 1 || every > DAYS_MOST))) return say(false, "Type how many days as a number, from 1 to 365.");
  if (typedButBad(f, "allowance", pays)) return say(false, "Type the money as a number.");
  if (pays && !who) return say(false, "Pick who does it, so the allowance goes to them.");
  return after(await saveRow("homestead_chores", null, { place_id: place, title, due_on: due, every_days: every, allowance_cents: pays || null, person_id: who, tz: await getTz() }), "Added. It shows in Today for whoever does it.", "/homestead", "/homestead/chores");
}
