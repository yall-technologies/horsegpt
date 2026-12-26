import "server-only";
import { me } from "@/lib/data/barn-team";
import { isId } from "../domain/parse-form";
import { send, type Sent } from "./call";

export const TURNOUT_DONE = { out: "They're out.", in: "They're back in.", undo: "Put back to not out yet.", kept: "Kept in today." } as const;
export type TurnoutStep = keyof typeof TURNOUT_DONE;
export const isStep = (s: string): s is TurnoutStep => Object.hasOwn(TURNOUT_DONE, s);

/** Writes down one group's turnout on one day, at the moment it happened. */
export async function turnoutTick(barn: string, group: string, step: TurnoutStep, why: string, when: { day: string; at: string }): Promise<Sent> {
  if (!isId(barn) || !isId(group)) return { ok: false, error: "Reload the page and try again." };
  const who = await me();
  const row = {
    out: { out_at: when.at, out_by: who, in_at: null, in_by: null, kept_in: null }, in: { in_at: when.at, in_by: who },
    undo: { out_at: null, out_by: null, in_at: null, in_by: null, kept_in: null },
    kept: { out_at: null, out_by: null, in_at: null, in_by: null, kept_in: why.trim() || "Kept in" },
  }[step];
  return send("turnout_ticks", (sb) => sb.from("turnout_ticks").upsert({ barn_id: barn, group_id: group, on_date: when.day, ...row }, { onConflict: "group_id,on_date" }).select("id").single());
}
