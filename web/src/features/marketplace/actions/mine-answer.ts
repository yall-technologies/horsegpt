"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@core/data/db";
import { change } from "../data/call";
import { id, LOST, say, text, type FormResult } from "../domain/form";

const STATUS: Record<string, string> = { sold: "sold", down: "withdrawn" };

/** The answer to "Is this still for sale?": yes, sold, or take it down. */
export async function answerStillForSale(_: FormResult, f: FormData): Promise<FormResult> {
  const listing = id(f, "listing");
  const answer = text(f, "answer");
  if (!listing || (answer !== "yes" && !STATUS[answer])) return say(false, LOST);
  if (answer === "yes") {
    const r = await change("listing_touch", { p_listing: listing, p_what: "still" });
    if (!r.ok) return say(false, r.error);
  } else {
    const { sb, userId } = await db();
    const { data, error } = await sb.from("listings").update({ status: STATUS[answer] }).eq("id", listing).eq("seller_id", userId ?? "").select("id");
    if (error || !data?.length) return say(false, "That didn't save. Refresh the page and try again.");
  }
  revalidatePath("/market/mine");
  revalidatePath(`/market/${listing}`);
  redirect(`/market/mine?done=${answer}`);
}
