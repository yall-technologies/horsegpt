"use server";
import { revalidatePath } from "next/cache";
import { change } from "../data/call";
import { LOST, id, on, said, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function claimOffer(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const offer = id(f, "offer");
  const hide = on(f, "hide");
  if (!offer) return said(false, LOST);
  const r = await change("sponsor_offer_claim", { p_offer: offer, p_hide: hide });
  if (r.ok) revalidatePath("/events/[slug]", "page");
  return after(r, hide ? "Hidden." : "Your code is ready.");
}
