import "server-only";
import { db } from "@core/data/db";
import { supabaseService } from "@core/supabase/service";
import { problemText } from "../domain/problems";
import type { Sent } from "./call";
import type { NewStream } from "./live-provider";

/** Notes where my own camera or voice plays from, or with no stream that it has stopped. The database takes this from our server alone, so nobody can point a live at another address. */
export async function keepStream(post: string, stream: Pick<NewStream, "id" | "watch"> | null): Promise<Sent<null>> {
  const svc = supabaseService(), { userId } = await db();
  if (!svc) return { ok: false, error: "Live from your phone is switched off right now." };
  const { error } = await svc.rpc("live_stream_set", { p_user: userId, p_post: post, p_stream: stream?.id ?? null, p_watch: stream?.watch ?? null });
  if (!error) return { ok: true, data: null };
  console.error("live_stream_set", error.code, error.message);
  return { ok: false, error: problemText(error.message) };
}
