import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { Sent } from "../domain/messages-data-shared";
import { sendError } from "./send-error";

export async function call<T>(fn: string, args: Record<string, unknown>): Promise<Sent<T>> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc(fn, args);
    if (error) return sendError(error);
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: "Not sent. Check your signal and tap Send again." };
  }
}
