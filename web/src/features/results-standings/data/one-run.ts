import "server-only";
import { eventPlacings, getEvent, isSrc, type EventHead, type Placing } from "@/lib/data/results-read";
import { runKey, runName, type RunName } from "../domain/run-key";

export type OneRun = { state: "ok"; line: Placing; show: EventHead | null; key: string } | { state: "gone" } | { state: "error"; why: string };

/** The run an address names, read fresh from its show, so the page never repeats what the address claims. */
export async function oneRun(name: RunName): Promise<OneRun> {
  if (!isSrc(name.src)) return { state: "gone" };
  const [show, placings] = await Promise.all([getEvent(name.src, name.event_ref), eventPlacings(name.src, name.event_ref)]);
  if (!placings.ok) return { state: "error", why: placings.error };
  const key = runKey(name);
  const at = { src: name.src, ref: name.event_ref };
  const line = placings.data.find((p) => { const n = runName(p, at); return n !== null && runKey(n) === key; });
  return line ? { state: "ok", line, show: show.ok ? show.data : null, key } : { state: "gone" };
}
