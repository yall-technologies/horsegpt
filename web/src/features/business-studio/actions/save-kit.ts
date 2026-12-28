"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { isTier } from "../domain/kits";

export async function saveKit(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page"), tier = text(f, "tier");
  if (!page || !isTier(tier)) return STALE;
  if (!text(f, "headline")) return wrong("Give it a headline.");
  const r = await send<string>("kit_save", { p_page: page, p_kit: id(f, "kit"), p_tier: tier, p_headline: text(f, "headline"), p_line: maybe(f, "line"), p_offer: id(f, "offer") });
  return told(r, "Ready to print.", "/business/studio", r.ok ? `/print/kit/${r.data}` : undefined);
}
