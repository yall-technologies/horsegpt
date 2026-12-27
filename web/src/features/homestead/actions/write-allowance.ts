"use server";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { after, saveRow } from "@core/data/rows";
import { cents, id, LOST, say, text, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

/** Writes down allowance paid out or added. It's a record only: no money moves. */
export async function writeAllowance(_: FormResult, f: FormData): Promise<FormResult> {
  const place = id(f, "place_id"), who = id(f, "person_id"), amount = cents(f, "amount"), out = f.get("way") !== "add";
  if (!place || !who) return say(false, LOST);
  if (!amount) return say(false, "Type the money as a number.");
  return after(await saveRow("homestead_allowance", null, { place_id: place, person_id: who, amount_cents: out ? -amount : amount, title: text(f, "title", FIELD.body) || (out ? "Paid out" : "Added"), on_date: todayIn(await getTz()) }), "Written down.", "/homestead/chores");
}
