"use server";
import { redirect } from "next/navigation";
import { after, dropRow } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

const TABLES = { place: "homestead_places", person: "homestead_people", list: "homestead_lists", item: "homestead_items", meal: "homestead_meals", chore: "homestead_chores", allowance: "homestead_allowance", date: "homestead_dates", ride: "homestead_rides" } as const;
/** Removes one saved row. A list takes its items with it, a person their rides and allowance, and a household everything in it. */
export async function removeHomeRow(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "id"), what = String(f.get("what") ?? "");
  if (!row || !Object.hasOwn(TABLES, what)) return say(false, LOST);
  const r = await dropRow(TABLES[what as keyof typeof TABLES], row);
  if (r.ok && what === "place") redirect("/homestead");
  return after(r, "Removed.", "/homestead", "/homestead/lists", "/homestead/meals", "/homestead/chores", "/homestead/dates", "/homestead/people");
}
