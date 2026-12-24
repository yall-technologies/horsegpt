import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { StatusBoard } from "../domain/status-words";

/** Problems staff have posted. Null when they can't be read, which is itself a sign something is wrong. */
export async function getStatusBoard(): Promise<StatusBoard | null> {
  try {
    const { data, error } = await (await supabaseServer()).rpc("status_board");
    return error ? null : (data as StatusBoard);
  } catch { return null; }
}
