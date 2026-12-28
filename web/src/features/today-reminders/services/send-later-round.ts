import "server-only";
import type { supabaseService } from "@core/supabase/service";
import { inBatches } from "../domain/in-batches";

/** The timed jobs' part: sends every message and reminder that is due, a batch at a time. Whatever is left goes in the next round. */
export const sendLaterRound = (svc: NonNullable<ReturnType<typeof supabaseService>>): Promise<number> =>
  inBatches(async (limit) => {
    const { data, error } = await svc.rpc("msg_later_round", { p_limit: limit });
    if (error) throw new Error(`messages for later not sent: ${error.code}`);
    return Number(data);
  });
