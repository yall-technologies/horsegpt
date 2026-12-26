"use server";
import { db, savedError } from "@core/data/db";
import { id, say, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

const NOTE_MAX = 300;

/** A private note on a saved ad. Only the member who saved it ever sees it. */
export async function savedNoteAction(_: FormResult, f: FormData): Promise<FormResult> {
  const listing = id(f, "listing");
  if (!listing) return say(false, "That ad wasn't found. Refresh the page.");
  const note = text(f, "note", NOTE_MAX);
  const { sb, userId } = await db();
  if (!userId) return say(false, "Sign in again to save.");
  const { error } = await sb.from("listing_saves").update({ note: note || null }).eq("user_id", userId).eq("listing_id", listing);
  return after(error ? savedError(error, "saved note") : { ok: true, id: listing }, note ? "Note saved." : "Note removed.", "/market/saved");
}
