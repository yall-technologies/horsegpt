"use server";
import { change } from "../data/call";
import { isUuid } from "../domain/form";

/** Counts that a member saw or opened sponsors. A count that doesn't save never gets in the member's way. */
export async function countSponsors(ids: string[], kind: "seen" | "opened"): Promise<void> {
  const list = ids.filter(isUuid);
  if (list.length && (kind === "seen" || kind === "opened")) await change("sponsor_seen", { p_sponsors: list, p_kind: kind });
}
