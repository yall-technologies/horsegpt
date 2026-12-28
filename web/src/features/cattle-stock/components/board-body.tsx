import "server-only";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { addDays } from "@/lib/care-dates";
import { READ } from "../config/limits";
import { stockBarns } from "../data/barns";
import { stockLists, stockNumbers } from "../data/rules";
import { allAnimals, allBreeding, allHerds, dueCare, herdMembers, onHold, useSince as readUseSince } from "../data/stock";
import { carrying, readyFor } from "../domain/ready";
import { byTag, isHere, kindOf, statusOf } from "../domain/words";
import { BoardFilters } from "./board-filters";
import { BoardList } from "./board-list";
import { isReady, needsRest, type BoardQuery, type BoardRow } from "./board-rows";
import { BoardSummary } from "./board-summary";
import { DueList } from "./due-list";
import { HoldNotShared } from "./hold-not-shared";
import { withRight } from "./log-rights";

const group = <T extends { stock_id: string }>(rows: T[]) => {
  const by = new Map<string, T[]>();
  for (const r of rows) by.set(r.stock_id, [...(by.get(r.stock_id) ?? []), r]);
  return by;
};
const unique = (words: string[]) => words.filter((w, i) => words.findIndex((x) => x.toLowerCase() === w.toLowerCase()) === i);

/** Reads the records, then shows the numbers, the care due, the search and the cards. */
export async function BoardBody({ query: asked, today }: { query: BoardQuery; today: string }) {
  const numbers = await stockNumbers();
  const [stock, use, hold, due, breeding, herds, members, { lists }, barns] = await Promise.all([
    allAnimals(), readUseSince(addDays(today, 1 - READ.days)), onHold(today), dueCare(numbers.stock_care_soon_days), allBreeding(), allHerds(), herdMembers(), stockLists(), stockBarns(),
  ]);
  // Without the runs and the holds a card would claim an animal is rested and clear, so nothing is shown.
  if (stock.failed || use.failed || hold.failed) return <ErrorState title="Your stock can't be read right now" body="Nothing is lost. Try again in a minute." />;
  if (stock.rows.length === 0) {
    return <EmptyState icon="flag" title="No stock yet" body="Add your roping steers, cutting cattle or goats by tag. Log runs each day and get a warning when one needs a rest."
      action={{ label: "Add an animal", href: "/stock/new" }} />;
  }
  const herdsFailed = herds.failed || members.failed;
  const open = herdsFailed ? [] : herds.rows.filter((h) => !h.archived_at);
  const query = herdsFailed ? { ...asked, herd: "" } : asked;
  const used = group(use.rows), held = group(hold.rows), inHerds = group(members.rows);
  const rows: BoardRow[] = [...stock.rows].sort(byTag).map((animal) => {
    const herdIds = (inHerds.get(animal.id) ?? []).map((m) => m.herd_id);
    return { animal, ready: readyFor(animal, used.get(animal.id) ?? [], held.get(animal.id) ?? [], today, numbers.rest), herdIds, herdNames: open.filter((h) => herdIds.includes(h.id)).map((h) => h.name) };
  });
  const here = rows.filter((r) => isHere(r.animal)), ids = new Set(here.map((r) => r.animal.id));
  const unshared = here.length - (await withRight(here.map((r) => r.animal), barns, "health")).length;
  const last = addDays(today, numbers.stock_births_soon_days);
  const births = carrying(breeding.rows).filter((c) => ids.has(c.stockId) && c.due && c.due <= last).length;
  return (
    <>
      <BoardSummary counts={[
        { label: "Head here", n: here.length, href: "/stock" },
        { label: "Ready today", n: here.filter((r) => isReady(r.ready)).length, href: "/stock?ready=1" },
        { label: "Need a rest", n: here.filter((r) => needsRest(r.ready)).length, href: "/stock?ready=rest" },
        { label: "On a medicine hold", n: here.filter((r) => r.ready.holdUntil).length, href: "/stock?ready=hold" },
        { label: "Care due", n: due.failed ? null : due.rows.length, href: "#care-due" },
        { label: "Births due", n: breeding.failed ? null : births, href: "/stock/births" },
      ]} />
      {unshared > 0 && <div className="mb-5"><HoldNotShared count={unshared} /></div>}
      <DueList rows={due.rows} failed={due.failed} days={numbers.stock_care_soon_days} today={today} />
      <h2 className="mb-2 text-[19px]">Your animals</h2>
      {herdsFailed && <div className="mb-4"><ErrorState title="Your herds can't be read right now" body="Nothing is lost. Try again in a minute." /></div>}
      <BoardFilters query={query} herds={open} kinds={unique([...lists.kind, ...stock.rows.map(kindOf)])} statuses={unique([...lists.status, ...stock.rows.map(statusOf)])} />
      <BoardList rows={rows} query={query} today={today} />
    </>
  );
}
