import "server-only";
import { liveNumbers } from "@core/policy/live";
import { rpc } from "@/lib/registry";
import { must, type Svc } from "../data/service";
import { READERS, type Listing } from "../domain/listing";

type Intake = { source: string; seen: number; added: number; problem: string | null };
const PROBLEM_MAX = 300;

/** Reads each source that is on and due, and keeps what it says. The database decides what's due; a failure is written on the source for staff. */
export async function readSources(svc: Svc): Promise<Intake[]> {
  const { events_pull_max } = await liveNumbers(["events_pull_max"]);
  const out: Intake[] = [];
  for (const [source, read] of Object.entries(READERS)) {
    if (!(await must<boolean>(svc.rpc("event_source_due", { p_key: source })))) continue;
    const r: Intake = { source, seen: 0, added: 0, problem: null };
    try {
      const rows = (await rpc<Listing[]>("horsegpt_events_ahead", { p_source: source, p_limit: events_pull_max })).map(read);
      if (!rows.length) throw new Error("The source sent no events");
      const [took] = await must<{ seen: number; added: number }[]>(svc.rpc("events_take_in", { p_key: source, p_rows: rows }));
      Object.assign(r, took);
    } catch (e) {
      r.problem = (e instanceof Error ? e.message : String(e)).slice(0, PROBLEM_MAX);
    }
    await must(svc.rpc("event_source_done", { p_key: source, p_seen: r.seen, p_new: r.added, p_problem: r.problem }));
    out.push(r);
  }
  return out;
}
