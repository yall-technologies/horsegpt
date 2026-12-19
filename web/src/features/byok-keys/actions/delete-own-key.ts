"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

// Removes the member's own AI key; HorseGPT's models answer again.
export async function deleteOwnKey(): Promise<{ error?: string }> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("byok_delete");
  if (error) return { error: "That didn't work. Try again in a minute." };
  revalidatePath("/settings");
  return {};
}
