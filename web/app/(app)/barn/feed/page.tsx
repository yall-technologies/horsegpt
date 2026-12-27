import type { Metadata } from "next";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { FeedBoard, FeedPlans } from "@/components/barn/feed-board";
import { FeedSwitch } from "@/components/barn/feed-switch";
import { FeedTv, type TvHorse } from "@/components/barn/feed-tv";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { TIMES } from "@/lib/barn-shared";
import { dayTitle, todayIn } from "@/lib/care-dates";
import { feedLineWords } from "@/lib/feed-deep";
import { feedBoard } from "@/lib/data/barn";
import { barnScope } from "@/lib/data/barn-scope";
import { feedInfo, feedPlansToday } from "@/lib/data/barn-deep";
import { callName, listHorses } from "@/lib/data/care";
import { listAssignments, listPlaces } from "@/lib/data/barn";
import { currentStays, walkOrder } from "@/lib/barn-map";
import { workBarn } from "@/lib/data/work-barn";
import { BarnChoice, FeedHelp, feedSlots } from "@features/barn-manager/server";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "Feed board" };

export default async function FeedPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const mode = view === "plans" || view === "tv" || view === "switch" ? view : "board";
  const tz = await getTz();
  const today = todayIn(tz);
  const scope = await barnScope();
  const [board, plans, horses, barn] = await Promise.all([feedBoard(today, scope), feedPlansToday(today, scope), mode === "plans" || mode === "switch" ? listHorses() : Promise.resolve({ rows: [], failed: false }), workBarn()]);
  const missing = board.state === "missing" || plans.state === "missing";
  const info = await feedInfo(today, board.rows);
  const [spots, moves] = mode === "board" && barn ? await Promise.all([listPlaces(barn.id), listAssignments(barn.id)]) : [{ rows: [] }, { rows: [] }];

  if (mode === "tv" && !missing) {
    const [places, stays] = barn ? await Promise.all([listPlaces(barn.id), listAssignments(barn.id)]) : [{ rows: [] }, { rows: [] }];
    const cur = currentStays(stays.rows, today);
    const placeName = new Map(places.rows.map((p) => [p.id, p.name]));
    const times = TIMES.filter((t) => board.rows.some((r) => r.time === t));
    const byHorse = new Map<string, TvHorse>();
    for (const r of board.rows) {
      const h = byHorse.get(r.animalId) ?? { id: r.animalId, name: r.name, place: placeName.get(cur.get(r.animalId)?.placeId ?? "") ?? null, cells: [] };
      h.cells.push({ planId: r.planId, time: r.time, fed: r.ticked, fedBy: info.fedBy[r.planId] ?? null, late: info.late.includes(r.planId), changes: (info.changes[r.planId] ?? []).map((c) => c.text),
        lines: r.items.map((i) => ({ kind: i.kind, text: feedLineWords(i).replace(/ \(soaked\)$/, ""), soaked: i.soaked })) });
      byHorse.set(r.animalId, h);
    }
    return <FeedTv barn={barn?.name ?? "Barn"} horses={[...byHorse.values()].sort((a, b) => a.name.localeCompare(b.name))} times={times}
      nowLabel={new Date().toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" })} dateLabel={dayTitle(today)} />;
  }
  const head = mode === "plans" ? "Feed plans" : mode === "switch" ? "Switch feeds slowly" : "Feed board";
  const more = mode === "plans" ? await feedSlots(plans.rows) : null;
  const names = horses.rows.filter((h) => !scope || scope.here(h.id)).map((h) => ({ id: h.id, name: callName(h) }));
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title={head} sub={mode === "plans" ? "What each horse gets at each feeding." : mode === "switch" ? "Move a horse to a new feed in small steps." : `${dayTitle(today)}. Tick each horse when it's fed.`}
        action={mode !== "board" ? <ButtonLink href="/barn/feed">Back to the board</ButtonLink> : <div className="flex flex-wrap gap-2"><ButtonLink href="/barn/feed?view=plans">Feed plans</ButtonLink><ButtonLink href="/tools/ration">Ration calculator</ButtonLink></div>} />
      <BarnTabs current="feed" />
      <BarnChoice />
      {missing ? <NotSwitchedOn what="The feed board" />
        : (board.state === "error" || plans.state === "error") && mode !== "switch" ? <ErrorState title="The feed board didn't load." body="It may be a weak signal. Reload the page to try again." />
        : mode === "plans" ? <FeedPlans {...more} plans={plans.rows} horses={names} />
        : mode === "switch" ? <FeedSwitch plans={plans.rows} horses={names} today={today} />
        : <FeedBoard rows={board.rows} hasPlans={plans.rows.length > 0} placeOf={walkOrder(spots.rows, moves.rows, today)} info={{ fedBy: info.fedBy, late: info.late, changes: info.changes }} />}
      {mode === "board" && !missing && <FeedHelp />}
    </>
  );
}
