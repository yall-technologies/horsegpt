"use server";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { me } from "@/lib/data/barn-team";
import { send } from "../data/call";
import { told, type Told } from "../data/words";
import { isId } from "../domain/parse-form";

const DONE = { out: "They're out.", in: "They're back in.", undo: "Put back to not out yet.", kept: "Kept in today." } as const;
type Step = keyof typeof DONE;

/** Marks today's turnout for one group: out, in, kept in with a reason, or start over. */
export async function tickTurnout(barn: string, group: string, step: Step, why = ""): Promise<Told> {
  if (!isId(barn) || !isId(group) || !Object.hasOwn(DONE, step)) return { ok: false, message: "Reload the page and try again." };
  const [who, tz] = await Promise.all([me(), getTz()]);
  const now = new Date().toISOString();
  const row = {
    out: { out_at: now, out_by: who, in_at: null, in_by: null, kept_in: null }, in: { in_at: now, in_by: who },
    undo: { out_at: null, out_by: null, in_at: null, in_by: null, kept_in: null },
    kept: { out_at: null, out_by: null, in_at: null, in_by: null, kept_in: why.trim() || "Kept in" },
  }[step];
  const r = await send("turnout_ticks", (sb) => sb.from("turnout_ticks").upsert({ barn_id: barn, group_id: group, on_date: todayIn(tz), ...row }, { onConflict: "group_id,on_date" }).select("id").single());
  return told(r, DONE[step]);
}
