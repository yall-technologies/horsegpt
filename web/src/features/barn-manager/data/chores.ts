import "server-only";
import { ymdIn } from "@/lib/care-dates";
import { assignedItems, type Assigned } from "@/lib/data/barn-team";
import { barnPrices } from "./prices";
import { barnRows } from "./rows";

export type ChoreMore = {
  id: string; event_id: string; place_id: string | null; count_total: number | null; needs_photo: boolean; for_kids: boolean; points: number;
  for_title: string | null;
  /** Only for somebody with money access; nobody else is told there is a price. */
  client_user_id?: string | null; charge_cents?: number | null;
};
export type ChoreReport = { event_id: string; occurs_at: string; user_id: string; state: "doing" | "done"; count_done: number | null; photo_path: string | null; note: string | null; points: number };
export type ChoreState = "todo" | "doing" | "done";
export type Chore = Assigned & { more: ChoreMore | null; reports: ChoreReport[]; state: ChoreState; day: string };
const MORE = "id,event_id,place_id,count_total,needs_photo,for_kids,points,for_title";
const REPORT = "event_id,occurs_at,user_id,state,count_done,photo_path,note,points";
const DAY_LETTERS = 10;

const same = (a: string, b: string) => Date.parse(a) === Date.parse(b);
export const stateOf = (status: string, reports: readonly ChoreReport[]): ChoreState => (status === "done" ? "done" : reports.length ? "doing" : "todo");

/** The barn's chores with who has started, how many are done and what each one needs. */
export async function barnChores(barn: string, tz: string, days = 1): Promise<{ rows: Chore[]; state: "ok" | "missing" | "error" }> {
  const [items, more, prices] = await Promise.all([assignedItems({ onlyMine: false, includeUnassigned: true, barn, days }), barnRows<ChoreMore>("chore_details", MORE, barn), barnPrices(barn, "chore")]);
  const list = items.rows.filter((a) => a.kind !== "shift" && a.status !== "skipped" && a.status !== "cancelled");
  // Reports are kept by planned date, and a chore moved to an earlier day can stand first in the list.
  const first = list.map((a) => a.originalAt).sort()[0]?.slice(0, DAY_LETTERS);
  const reports = first ? (await barnRows<ChoreReport>("chore_reports", REPORT, barn, { from: { occurs_at: `${first}T00:00:00Z` } })).rows : [];
  const moreOf = (id: string): ChoreMore | null => {
    const row = more.rows.find((m) => m.event_id === id), price = prices.get(id);
    return row ? { ...row, client_user_id: price?.client_user_id, charge_cents: price?.cents } : null;
  };
  return {
    state: items.state,
    rows: list.map((a) => {
      const mine = reports.filter((r) => r.event_id === a.eventId && same(r.occurs_at, a.originalAt));
      return { ...a, more: moreOf(a.eventId), reports: mine, state: stateOf(a.status, mine), day: ymdIn(a.occursAt, tz) };
    }),
  };
}
/** What is on the board today: today's chores, and older ones nobody finished. */
export const onToday = (c: Chore, today: string) => c.day === today || (c.day < today && c.state !== "done" && c.repeat === "none");
