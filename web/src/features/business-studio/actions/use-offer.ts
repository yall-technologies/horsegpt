"use server";
import { send, told } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { STUDIO_WORDS } from "../domain/words";

/** The counter: staff type the member's six letters once. */
export async function useOffer(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page");
  if (!page) return STALE;
  const r = await send<{ title: string; who: string | null }[]>("offer_use", { p_page: page, p_pass: text(f, "pass") }, STUDIO_WORDS), used = r.ok ? r.data[0] : undefined;
  return told(r, `Good to go: ${used?.title ?? "offer"}${used?.who ? ` for ${used.who}` : ""}. It's marked used.`, "/business/studio");
}
