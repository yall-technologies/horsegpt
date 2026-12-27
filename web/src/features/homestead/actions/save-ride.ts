"use server";
import { after, saveRow } from "@core/data/rows";
import type { Words } from "@core/forms/problems";
import { day, id, LOST, say, text, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";

const WORDS: Words = [[/row-level security/, "Only a child's linked parent can set up their rides."]];
export async function saveRide(_: FormResult, f: FormData): Promise<FormResult> {
  const place = id(f, "place_id"), rider = id(f, "rider_id"), on = day(f, "on_date"), title = text(f, "title", FIELD.title);
  if (!place) return say(false, LOST);
  if (!rider) return say(false, "Pick who needs the ride.");
  if (!title) return say(false, "Say what the ride is for.");
  if (!on) return say(false, "Pick a real day.");
  return after(await saveRow("homestead_rides", null, {
    place_id: place, rider_id: rider, driver_id: id(f, "driver_id"), title, on_date: on, pick_up_time: words(f, "pick_up_time", FIELD.time), pick_up_place: words(f, "pick_up_place", FIELD.place), drop_off_place: words(f, "drop_off_place", FIELD.place), notes: words(f, "notes", FIELD.ride),
  }, WORDS), "Added.", "/homestead", "/homestead/dates");
}
