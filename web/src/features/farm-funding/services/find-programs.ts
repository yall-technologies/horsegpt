import "server-only";
import { readLiveFlag } from "@core/policy/live-flag";
import { liveText } from "@core/policy/live";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { programs } from "../data/programs";
import { inState, KINDS, nextDue, type ProgramKind } from "../domain/program";

/** The programs on Admin's list, for the assistant to read out. It never says who qualifies. */
export async function findPrograms({ kind, state }: { kind?: ProgramKind; state?: string }) {
  if (!(await readLiveFlag("app_farmfund"))) return { error: "FarmFund is switched off right now." };
  const [{ state: got, rows }, note, tz] = await Promise.all([programs(), liveText("farmfund_advice_note"), getTz()]);
  if (got !== "ok") return { error: "The programs could not be read right now." };
  const today = todayIn(tz), wanted = rows.filter((p) => (!kind || p.kind === kind) && inState(p, state?.toUpperCase() ?? null));
  return {
    programs: wanted.map((p) => ({ name: p.name, run_by: p.agency, kind: KINDS[p.kind], for_youth: p.who === "youth", states: p.states.length ? p.states : "every state", what_for: p.summary, pays: p.pays, last_day: nextDue(p, today), about_dates: p.dueWords, facts_read_on: p.checkedOn, official_page: p.link, open: `/fund/programs/${p.key}` })),
    say: `Never say the member qualifies: say a program may fit and that the agency decides. ${note}`,
  };
}
