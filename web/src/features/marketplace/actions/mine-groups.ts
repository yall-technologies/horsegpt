"use server";
import { change } from "../data/call";
import { id, isUuid, LOST, say, type FormResult } from "../domain/form";
import { after } from "../services/after";

export async function setAdGroups(_: FormResult, f: FormData): Promise<FormResult> {
  const listing = id(f, "listing");
  if (!listing) return say(false, LOST);
  const groups = f.getAll("group").filter(isUuid);
  return after(await change("listing_groups_set", { p_listing: listing, p_groups: groups }), "Your group boards are saved.", "/market/mine");
}
