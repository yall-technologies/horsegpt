import "server-only";
import { rpc } from "@/lib/registry";
import type { EventMore, HorseMore, Kind, Src } from "../domain/published-types";
import type { RunMore } from "../domain/run-extras";
import { FIELD } from "../config/limits";

// Extra details per event, run and horse (registry 20261219_statbook_event_run_extras.sql). Only barrel sources carry them.
// Each read is extra: when the lookup isn't in the results database yet, or fails, the page shows what it showed before.

async function soft<T>(fn: string, args: Record<string, string | number | null>, none: T): Promise<T> {
  try {
    return (await rpc<T | null>(fn, args)) ?? none;
  } catch {
    return none;
  }
}

export const eventMore = (src: Src, ref: string) =>
  src === "barrel" ? soft<EventMore | null>("horsegpt_event_more", { p_src: src, p_ref: ref.slice(0, FIELD.name) }, null) : Promise.resolve(null);
export const resultsMore = (kind: Kind, src: Src, ref: string, limit: number) =>
  src === "barrel" ? soft<RunMore[]>("horsegpt_results_more", { p_kind: kind, p_ref: ref.slice(0, FIELD.name), p_limit: limit }, []) : Promise.resolve([]);
export const horseMore = (src: Src, ref: string) =>
  src === "barrel" ? soft<HorseMore | null>("horsegpt_results_horse_more", { p_ref: ref.slice(0, FIELD.name) }, null) : Promise.resolve(null);
