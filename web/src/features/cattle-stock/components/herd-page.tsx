import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { addDays, todayIn } from "@/lib/care-dates";
import { READ } from "../config/limits";
import { rightsTo, stockBarns } from "../data/barns";
import { nearEvents } from "../data/jobs";
import { stockLists, stockNumbers } from "../data/rules";
import { allAnimals, allWeights, careLists, herdChecks, herdMembers, herdMoves, oneHerd, onHold, useSince as runsSince } from "../data/stock";
import { headIn } from "../domain/counts";
import { pickRows } from "../domain/pick";
import { readyFor } from "../domain/ready";
import { byTag, isHere } from "../domain/words";
import { HerdActions } from "./herd-actions";
import { HerdAnimals } from "./herd-animals";
import { HerdForm } from "./herd-form";
import { HerdHistory } from "./herd-history";
import { HerdSection } from "./herd-section";
import { HerdWeights } from "./herd-weights";
import { HoldNotShared } from "./hold-not-shared";
import { withRight } from "./log-rights";

export const herdMetadata: Metadata = { title: "Herd" };

const back = <p className="mb-2"><Link href="/stock/herds" className="inline-flex min-h-11 items-center underline">Back to herds</Link></p>;
const unread = <ErrorState title="Your herds can't be read right now" body="Nothing is lost. Try again in a minute." />;

export async function HerdPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { herd, failed } = await oneHerd(id);
  if (failed) return <>{back}{unread}</>;
  if (!herd) notFound();
  const today = todayIn(await getTz());
  const numbers = await stockNumbers();
  const [animals, members, use, holds, weights, moves, checks, saved, words, events, barns, offline, market] = await Promise.all([
    allAnimals(), herdMembers(), runsSince(addDays(today, 1 - READ.days)), onHold(today), allWeights(), herdMoves(herd.id), herdChecks(herd.id), careLists(), stockLists(),
    nearEvents(today, numbers.stock_event_days), stockBarns(), readLiveFlag("stock_offline"), readLiveFlag("stock_to_market"),
  ]);
  if (animals.failed || members.failed) return <>{back}<PageHeader title={herd.name} />{unread}</>;
  const rights = await rightsTo(herd, barns);
  const inIt = new Set(members.rows.filter((m) => m.herd_id === herd.id).map((m) => m.stock_id));
  const listed = animals.rows.filter((a) => inIt.has(a.id)).sort(byTag), here = listed.filter(isHere);
  const rows = here.map((a) => ({ animal: a, ready: readyFor(a, use.rows.filter((u) => u.stock_id === a.id), holds.rows.filter((h) => h.stock_id === a.id), today, numbers.rest) }));
  const unshared = here.length - (await withRight(here, barns, "health")).length;
  const head = headIn([herd], members.rows, animals.rows).get(herd.id) ?? 0;
  const others = pickRows(animals.rows.filter((a) => !inIt.has(a.id) && a.owner_id === herd.owner_id), today);
  return (
    <>
      {back}
      <PageHeader title={herd.name}
        sub={[`${head.toLocaleString("en-US")} head`, herd.place ?? "Place not written down", herd.used_for].filter(Boolean).join(" · ")}
        action={herd.archived_at ? <Badge>Closed</Badge> : undefined}>
        {herd.notes && <p className="mt-1 long-text">{herd.notes}</p>}
      </PageHeader>
      <div className="grid gap-5">
        <div className="flex flex-wrap gap-2">
          {market && rights.mine && <ButtonLink href={`/stock/sell?herd=${herd.id}`} size="sm">Sell this herd</ButtonLink>}
          <ButtonLink href={`/print/stock?herd=${herd.id}`} size="sm">Print this herd</ButtonLink>
        </div>
        {(use.failed || holds.failed) && <ErrorState title="Rest and medicine records can't be read right now" body="Check an animal's own page before you use it." />}
        <HoldNotShared count={unshared} />
        {listed.length === 0 ? (
          <Card><p>{herd.head_only ? `This herd is kept as a count of ${herd.head_only.toLocaleString("en-US")} head. No animals are listed one by one, so there is nothing to log for each of them.` : "No animals are in this herd yet."}</p></Card>
        ) : <HerdAnimals herd={herd.id} rows={rows} gone={listed.filter((a) => !isHere(a))} edit={rights.edit} />}
        {!herd.archived_at && (
          <HerdActions herd={herd.id} today={today} offline={offline} here={pickRows(here, today)} others={others} edit={rights.edit} money={rights.money}
            events={events.rows} careKinds={words.lists.care} saved={saved.rows} costKinds={words.lists.cost} />
        )}
        {here.length > 0 && (weights.failed
          ? <ErrorState title="The weights can't be read right now" body="Nothing is lost. Try again in a minute." />
          : <HerdWeights animals={here.map((a) => a.id)} weights={weights.rows} target={herd.target_weight_lb} />)}
        <HerdHistory moves={moves.rows} movesFailed={moves.failed} checks={checks.rows} checksFailed={checks.failed} tags={new Map(animals.rows.map((a) => [a.id, a.tag]))} />
        {rights.edit && <HerdSection title="Change this herd"><HerdForm herd={herd} uses={words.lists.use} barns={barns} /></HerdSection>}
      </div>
    </>
  );
}
