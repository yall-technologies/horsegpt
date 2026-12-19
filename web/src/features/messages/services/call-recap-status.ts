import "server-only";
import { call } from "./call";

// How many on this call said yes to a recap, whether I did, whether everyone has, and whether it was made.
export type RecapStatus = { agreed: number; people: number; mine: boolean; ready: boolean; made: boolean };

export async function callRecapStatus(callId: string): Promise<RecapStatus | null> {
  const r = await call<RecapStatus[]>("call_recap_status", { p_call: callId });
  return r.ok ? r.data[0] ?? null : null;
}
