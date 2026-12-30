"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";

const CARDS = "/ai/proactive";

/** Stop or start one kind of card. */
export async function setCardKind(slug: string, muted: boolean): Promise<boolean> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("proactive_mute", { p_slug: slug, p_on: muted });
  if (!error) revalidatePath(CARDS);
  return !error;
}
