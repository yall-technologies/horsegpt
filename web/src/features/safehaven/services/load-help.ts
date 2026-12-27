import "server-only";
import { getMe } from "@core/supabase/server";
import { ymdIn, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { LIST } from "../config/limits";
import { matching } from "../domain/help-match";
import { COLS, type Ask, type Program } from "./rows";

/** The member's own requests, each with the programs that fit, and every program known. An admin also gets the ones switched off. */
export async function loadHelp() {
  const [{ sb }, me, tz] = await Promise.all([db(), getMe(), getTz()]);
  if (!me) return null;
  const [asks, programs] = await Promise.all([
    loadRows<Ask>(sb.from("safehaven_help").select(COLS.ask).eq("owner_id", me.userId).order("created_at", { ascending: false }).limit(LIST.help)),
    loadRows<Program>(sb.from("safehaven_programs").select(COLS.program).order("name").limit(LIST.programs)),
  ]);
  const on = programs.rows.filter((p) => p.active);
  return { today: todayIn(tz), admin: me.isAdmin, asks: asks.rows.map((a) => ({ a: { ...a, day: ymdIn(a.created_at, tz) }, fits: matching(on, a.needs, a.state) })), programs: on, all: programs.rows, failed: asks.state === "error" || programs.state === "error" };
}
export type Help = NonNullable<Awaited<ReturnType<typeof loadHelp>>>;
