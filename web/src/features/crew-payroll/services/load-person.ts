import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { liveNumbers } from "@core/policy/live";
import { isUuid } from "@core/forms/read";
import type { Book } from "@features/money";
import { LIST } from "../config/limits";
import { loadCrew } from "./load-crew";
import { COLS, type Agreement, type Credit, type Housing, type Run, type RunLine, type Stay } from "./rows";

export type PaidLine = RunLine & { crew_runs: Run };
/** One person on the crew: what differs for them, papers, agreements, lessons, housing and the pay runs they were on. */
export async function loadPerson(book: Book, id: string) {
  if (!isUuid(id)) return null;
  const [crew, { sb }, n] = await Promise.all([loadCrew(book), db(), liveNumbers(["crewpay_shown"] as const)]);
  const p = [...crew.here, ...crew.away].find((x) => x.w.id === id);
  if (!p) return crew.failed ? { crew, p: null } : null;
  const [agreements, credits, stays, lines] = await Promise.all([
    loadRows<Agreement>(sb.from("crew_agreements").select(COLS.agreement).eq("crew_id", id).order("starts_on", { ascending: false }).limit(n.crewpay_shown)),
    loadRows<Credit>(sb.from("crew_credits").select(COLS.credit).eq("crew_id", id).order("on_day", { ascending: false })),
    loadRows<Stay & { crew_housing: Pick<Housing, "name"> }>(sb.from("crew_stays").select(`${COLS.stay},crew_housing(name)`).eq("crew_id", id).order("from_on", { ascending: false }).limit(n.crewpay_shown)),
    loadRows<PaidLine>(sb.from("crew_run_lines").select(`${COLS.line},crew_runs(${COLS.run})`).eq("crew_id", id).limit(LIST.lines)),
  ]);
  return { crew, p, agreements: agreements.rows, credits: credits.rows, shown: n.crewpay_shown, stays: stays.rows, lines: lines.rows.filter((l) => l.crew_runs.status !== "draft").sort((a, b) => b.crew_runs.through_on.localeCompare(a.crew_runs.through_on)).slice(0, n.crewpay_shown),
    failed: crew.failed || [agreements, credits, stays, lines].some((r) => r.state !== "ok") };
}
