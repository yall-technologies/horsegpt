"use server";
import { send, told } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";

const DONE: Record<string, string> = { live: "It's running.", paused: "Paused. Nobody new can save it.", ended: "Ended. Saved ones stop working." };

export async function setOffer(_: DeskResult, f: FormData): Promise<DeskResult> {
  const offer = id(f, "offer"), to = text(f, "to"), done = DONE[to];
  if (!offer || !done) return STALE;
  return told(await send("offer_status", { p_offer: offer, p_status: to }), done, "/business/studio");
}
