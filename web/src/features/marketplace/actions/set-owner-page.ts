"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { ActionResult } from "@/components/community/action-form";

/** Points the seller's ad at a horse page they hold as owner, or takes it off when the page is empty. The database checks both. */
export async function setOwnerPageAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const [listing, page] = [String(f.get("listing") ?? ""), String(f.get("page") ?? "")];
  const { error } = await (await supabaseServer()).rpc("listing_owner_page_set", { p_listing: listing, p_slug: page || null });
  if (error) return { ok: false, message: error.message.includes("HG_NOT_OWNER") ? "You don't hold that page as its owner anymore. Pick another." : "That didn't save. Try again." };
  revalidatePath(`/market/${listing}`);
  return page ? null : { ok: true, message: "Taken off. Buyers no longer see it." };
}
