"use server";
import { db, savedError } from "@core/data/db";
import { id, say, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

const HOW_OFTEN = ["now", "daily", "weekly", "off"];

/** Change how often a saved search tells the member (off is paused), or rename it. */
export async function savedAlertChangeAction(_: FormResult, f: FormData): Promise<FormResult> {
  const alert = id(f, "id");
  if (!alert) return say(false, "That saved search wasn't found. Refresh the page.");
  const what = text(f, "do");
  const often = what === "pause" ? "off" : what === "resume" ? "daily" : text(f, "how_often");
  const name = text(f, "label");
  if (what === "rename" && !name) return say(false, "Give the search a name.");
  if (what !== "rename" && !HOW_OFTEN.includes(often)) return say(false, "Pick how often to be told.");
  const { sb, userId } = await db();
  if (!userId) return say(false, "Sign in again to save.");
  const { error } = await sb.from("listing_alerts").update(what === "rename" ? { label: name } : { how_often: often }).eq("id", alert).eq("owner_id", userId);
  const words = what === "rename" ? "Name saved." : often === "off" ? "Paused. No notices for this search." : "Notices are on for this search.";
  return after(error ? savedError(error, "saved search") : { ok: true, id: alert }, words, "/market/saved");
}
