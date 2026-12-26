import "server-only";
import { limitIn } from "@core/policy";
import { getMe, supabaseServer } from "@core/supabase/server";
import { secondCopy, type HorseValues } from "../domain/horse-form";
import { ownedNames } from "./owned-names";

export type Saved = { ok: true; id: string } | { ok: false; error: string };

/** Adds a horse to my horses, on one of my farm or business pages when given. "Who can see it" is the Admin default unless the member picks Only me. */
export async function insertHorse(v: HorseValues, extra: { farmId?: string; onlyMe: boolean }): Promise<Saved> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in again." };
  const dup = secondCopy(await ownedNames(me.userId), v);
  if (dup) return { ok: false, error: dup };
  const sb = await supabaseServer();
  const { data, error } = await sb.from("animals").insert({ ...v, ...(extra.farmId ? { farm_id: extra.farmId } : {}), ...(extra.onlyMe ? { visibility: "private" } : {}) }).select("id").single();
  if (error?.message.includes("HG_RATE_LIMIT")) return { ok: false, error: `You've added ${limitIn(error.message) ?? "all the"} horses today, the daily limit. You can add more tomorrow.` };
  if (error || !data) return { ok: false, error: "The horse didn't save. Check your signal and try again." };
  return { ok: true, id: (data as { id: string }).id };
}
