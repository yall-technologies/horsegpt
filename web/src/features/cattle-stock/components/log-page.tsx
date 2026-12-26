import type { Metadata } from "next";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { todayIn } from "@/lib/care-dates";
import { stockBarns } from "../data/barns";
import { nearEvents } from "../data/jobs";
import { soldWords, stockLists, stockNumbers } from "../data/rules";
import { allAnimals, allHerds, careLists, herdMembers, onHold } from "../data/stock";
import { herdOptions } from "../domain/counts";
import { heldOf } from "../domain/hold";
import { pickRows } from "../domain/pick";
import { byTag, isHere } from "../domain/words";
import { CareForm } from "./care-form";
import { CareLists } from "./care-lists";
import { Chute } from "./chute";
import { CostForm } from "./cost-form";
import { withRight } from "./log-rights";
import { StatusForm } from "./status-form";
import { StockNav } from "./stock-nav";
import { UseForm } from "./use-form";

export const logMetadata: Metadata = { title: "Log for many" };

const TABS = [["use", "Use"], ["care", "Care"], ["weight", "Weights"], ["cost", "Cost"], ["status", "Status"]] as const;
type What = (typeof TABS)[number][0];
const HEADING: Record<What, string> = { use: "Log use", care: "Log care", weight: "Weigh them", cost: "Add a cost", status: "Change status" };

// One place to log for many animals at once.
export async function LogPage({ searchParams }: { searchParams: Promise<{ what?: string }> }) {
  const sp = await searchParams;
  const what: What = TABS.find(([k]) => k === sp.what)?.[0] ?? "use";
  const today = todayIn(await getTz());
  const numbers = await stockNumbers();
  const [animals, herds, members, saved, words, events, barns, offline, jobs] = await Promise.all([
    allAnimals(), allHerds(), herdMembers(), careLists(), stockLists(), nearEvents(today, numbers.stock_event_days), stockBarns(), readLiveFlag("stock_offline"), readLiveFlag("stock_jobs"),
  ]);
  const allowed = what === "cost" ? await withRight(animals.rows, barns, "money") : what === "status" ? await withRight(animals.rows, barns, "edit") : animals.rows;
  const rows = pickRows(allowed, today);
  const target = { rows, herds: herdOptions(herds.rows, members.rows, allowed).filter((h) => h.head > 0) };
  const money = what === "status" && (await withRight(allowed, barns, "money")).length === allowed.length;
  const status = what === "status" && { money, sells: await soldWords(), holds: await onHold(today), unshared: allowed.filter(isHere).length - (await withRight(allowed.filter(isHere), barns, "health")).length };
  return (
    <>
      <PageHeader title="Log" sub="Write it down once for one animal, a few, or a whole herd." />
      <StockNav current="log" jobs={jobs} />
      <Tabs label="What to log" current={what} items={TABS.map(([key, label]) => ({ key, label, href: `/stock/log?what=${key}` }))} />
      {animals.failed || herds.failed || members.failed ? <ErrorState title="Your herds can't be read right now" body="Nothing is lost. Try again in a minute." />
        : !animals.rows.some(isHere) ? <EmptyState icon="flag" title="No animals to log for" body="Add your stock by tag first." action={{ label: "Add an animal", href: "/stock/new" }} />
        : rows.length === 0 ? <EmptyState icon="flag" title="Nothing here for you to change" body={what === "cost" ? "Money for this stock is kept by the people the barn gave that right to." : "Status is changed by the owner or someone the barn gave that right to."} action={{ label: "Back to stock", href: "/stock" }} />
        : (
          <div className="grid gap-5">
            <Card>
              <h2 className="mb-3 text-[17px]">{HEADING[what]}</h2>
              {what === "use" && <UseForm target={target} today={today} events={events.rows} offline={offline} />}
              {what === "care" && <CareForm target={target} today={today} kinds={words.lists.care} saved={saved.rows} offline={offline} />}
              {what === "weight" && <Chute animals={animals.rows.filter(isHere).sort(byTag).map((a) => ({ id: a.id, tag: a.tag, name: a.name, official: a.official_id }))} today={today} offline={offline} />}
              {what === "cost" && <CostForm target={target} today={today} kinds={words.lists.cost} />}
              {status && (status.holds.failed ? <ErrorState title="Medicine holds can't be read right now" body="Nothing is lost. Try again in a minute." />
                : <StatusForm target={target} today={today} statuses={words.lists.status} sells={status.sells} money={status.money} held={heldOf(allowed.filter(isHere), status.holds.rows, today)} unshared={status.unshared} />)}
            </Card>
            {what === "care" && (saved.failed ? <ErrorState title="Your saved care lists can't be read right now" body="Nothing is lost. Try again in a minute." /> : <CareLists saved={saved.rows} kinds={words.lists.care} />)}
          </div>
        )}
    </>
  );
}
