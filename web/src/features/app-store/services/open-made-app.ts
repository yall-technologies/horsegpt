import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { MadeApp } from "../domain/made-app";

/** One made app as this member may see it. "draft" is for its maker: the change not shared yet. */
export async function openMadeApp(id: string, draft = false): Promise<MadeApp | null> {
  const { data, error } = await (await supabaseServer()).rpc("mini_app_open", { p_app: id, p_draft: draft });
  if (error) throw new Error(error.message);
  return (data as MadeApp | null) ?? null;
}
