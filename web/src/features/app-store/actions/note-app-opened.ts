"use server";
import { supabaseServer } from "@core/supabase/server";

/** Counts an open for "Opened lately". It never stops the screen: a failed count is simply not counted. */
export async function noteAppOpened(app: string): Promise<void> {
  await (await supabaseServer()).rpc("app_opened", { p_app: app });
}
