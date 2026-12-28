"use server";
import { send, told } from "@core/desk/call";
import { id } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { STUDIO_WORDS } from "../domain/words";

export async function takeOffer(_: DeskResult, f: FormData): Promise<DeskResult> {
  const offer = id(f, "offer");
  if (!offer) return STALE;
  const r = await send<string>("offer_take", { p_offer: offer }, STUDIO_WORDS);
  return told(r, `Saved. Show these letters when you pay: ${r.ok ? r.data : ""}`, "/profiles");
}
