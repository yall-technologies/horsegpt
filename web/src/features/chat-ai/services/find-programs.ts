import "server-only";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { liveText } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { inState, KINDS, nextDue, type Program } from "@features/farm-funding";
import { todayIn } from "@/lib/care-dates";

type Row = {
  program_key: string; name: string; agency: string; kind: Program["kind"]; who: Program["who"]; states: string[]; summary: string; pays: string | null; link: string; checked_on: string | null;
  due_words: string | null; due_on: string | null; due_month: number | null; due_day: number | null; after_loss: boolean;
};
const COLUMNS = "program_key,name,agency,kind,who,states,summary,pays,link,checked_on,due_words,due_on,due_month,due_day,after_loss";

/** The programs on Admin's list, to read out. It never says who qualifies. */
export async function findPrograms({ kind, state }: { kind?: Program["kind"]; state?: string }) {
  if (!(await readLiveFlag("app_farmfund"))) return { error: "FarmFund is switched off right now." };
  const { sb } = await db();
  const [r, note, tz] = await Promise.all([loadRows<Row>(sb.from("fund_programs").select(COLUMNS).eq("active", true).order("sort_order")), liveText("farmfund_advice_note"), getTz()]);
  if (r.state !== "ok") return { error: "The programs could not be read right now." };
  const today = todayIn(tz), wanted = r.rows.filter((p) => (!kind || p.kind === kind) && inState(p, state?.toUpperCase() ?? null));
  return {
    programs: wanted.map((p) => ({
      name: p.name, run_by: p.agency, kind: KINDS[p.kind], for_youth: p.who === "youth", states: p.states.length ? p.states : "every state", what_for: p.summary, pays: p.pays,
      last_day: nextDue({ dueOn: p.due_on, dueMonth: p.due_month, dueDay: p.due_day, afterLoss: p.after_loss }, today), about_dates: p.due_words, facts_read_on: p.checked_on, official_page: p.link, open: `/fund/programs/${p.program_key}`,
    })),
    say: `Never say the member qualifies: say a program may fit and that the agency decides. ${note}`,
  };
}
