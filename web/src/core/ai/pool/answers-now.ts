import "server-only";
import { liveNumbers } from "@core/policy/live";
import { nobodyHome } from "../service-down";

const MS_PER_SECOND = 1000;
const KEEP_MS = 15_000;
const seen = new Map<string, { at: number; there: Promise<boolean> }>();

async function ask(address: string, key: string, mostMs: number): Promise<boolean> {
  const { ai_model_list_wait_seconds: wait } = await liveNumbers(["ai_model_list_wait_seconds"] as const);
  try {
    const r = await fetch(`${address.replace(/\/+$/, "")}/models`, { headers: { authorization: `Bearer ${key}` }, redirect: "error", signal: AbortSignal.timeout(Math.min(wait * MS_PER_SECOND, mostMs)) });
    await r.body?.cancel();
    return !nobodyHome(r.status);
  } catch { return false; }
}

/** Is our own computer there right now? Asks for its list of models, never a question, and keeps the answer for a moment.
 *  Waits no longer than the wait Admin set for the model, so a computer that is off doesn't hold up the next AI. */
export function answersNow(account: string, address: string, key: string, timeoutMs?: number | null): Promise<boolean> {
  const last = seen.get(account);
  if (last && Date.now() - last.at < KEEP_MS) return last.there;
  const there = ask(address, key, timeoutMs ?? Infinity);
  seen.set(account, { at: Date.now(), there });
  return there;
}
