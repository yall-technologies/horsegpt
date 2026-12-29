import "server-only";
import { NextResponse } from "next/server";
import { supabaseService } from "@core/supabase/service";
import { eventProblem } from "../domain/problems";
import { parseTimerBody, TIMER_BODY_MAX_BYTES } from "../domain/timer-reads";

const BEARER = /^Bearer (hgt_[0-9a-f]{1,128})$/i;
const answer = (status: number, error: string) => NextResponse.json({ error }, { status });
const wrongKey = () => answer(401, "This timer is not paired. Check the key.");

/** A paired timer sends its readings. Its key is the only way in: no cookies, and the key is never logged. */
export async function timersPost(req: Request) {
  const key = BEARER.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!key) return wrongKey();
  const tooBig = () => answer(413, "That message is too big. Send fewer readings at once.");
  if (Number(req.headers.get("content-length")) > TIMER_BODY_MAX_BYTES) return tooBig();
  const bytes = await req.arrayBuffer();
  if (bytes.byteLength > TIMER_BODY_MAX_BYTES) return tooBig();
  const body = parseTimerBody(new TextDecoder().decode(bytes));
  if (!body.ok) return answer(400, body.error);
  const svc = supabaseService();
  if (!svc) return answer(503, "Timers can't be taken right now.");
  const { data, error } = await svc.rpc("timer_take", { p_key: key, p_reads: body.reads });
  if (error) {
    if (error.message.includes("HG_NOT_ALLOWED")) return wrongKey();
    if (/HG_TOO_MANY|HG_BAD_VALUE/.test(error.message)) return answer(400, eventProblem(error.message) ?? "Those readings don't look right.");
    console.error("[timers] timer_take failed:", error.code);
    return answer(503, "That didn't save. Send it again.");
  }
  const [row] = (data ?? []) as { taken: number; saved: number; problem: string | null }[];
  return NextResponse.json({ taken: row?.taken ?? 0, saved: row?.saved ?? 0, problem: row?.problem ?? null });
}
