"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer, getMe } from "@core/supabase/server";

/** Takes the member's USDOT record off their posts. */
export async function removeUsdotAction(): Promise<void> {
  const me = await getMe();
  if (me) await (await supabaseServer()).from("hauler_records").delete().eq("user_id", me.userId);
  revalidatePath("/travel/haul");
}
