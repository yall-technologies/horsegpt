import type { Metadata } from "next";
import Link from "next/link";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { addDays, todayIn } from "@/lib/care-dates";
import { READ } from "../config/limits";
import { stockBarns } from "../data/barns";
import { stockLists, stockNumbers } from "../data/rules";
import { allAnimals, allHerds, herdMembers, onHold, useSince as runsSince } from "../data/stock";
import { headIn } from "../domain/counts";
import { readyFor } from "../domain/ready";
import type { Herd } from "../domain/types";
import { isHere } from "../domain/words";
import { HerdForm } from "./herd-form";
import { StockNav } from "./stock-nav";

export const herdsMetadata: Metadata = { title: "Herds and pens" };

type Counts = { head: number; rest: number | null; hold: number | null };

// One herd on the list: how many, where, and who needs looking after.
function HerdCard({ herd, head, rest, hold }: { herd: Herd } & Counts) {
  return (
    <li>
      <Link href={`/stock/herds/${herd.id}`} className="grid h-full content-start gap-1.5 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
        <span className="font-bold long-text">{herd.name}</span>
        <span className="num text-[15px]">{head.toLocaleString("en-US")} head</span>
        <span className="text-[15px] text-muted long-text">{[herd.place ?? "Place not written down", herd.used_for].filter(Boolean).join(" · ")}</span>
        <span className="flex flex-wrap gap-2">
          {Boolean(rest) && <Badge tone="warn">{rest} {rest === 1 ? "needs" : "need"} a rest</Badge>}
          {Boolean(hold) && <Badge tone="danger">{hold} on a medicine hold</Badge>}
        </span>
      </Link>
    </li>
  );
}

export async function HerdsPage() {
  const today = todayIn(await getTz());
  const [herds, members, animals, use, holds, numbers, words, barns, jobs] = await Promise.all([
    allHerds(), herdMembers(), allAnimals(), runsSince(addDays(today, 1 - READ.days)), onHold(today), stockNumbers(), stockLists(), stockBarns(), readLiveFlag("stock_jobs"),
  ]);
  const head = headIn(herds.rows, members.rows, animals.rows);
  const held = new Set(holds.rows.map((h) => h.stock_id));
  const tired = new Set(animals.rows.filter((a) => isHere(a) && readyFor(a, use.rows.filter((u) => u.stock_id === a.id), [], today, numbers.rest).warnings.some((w) => w.level !== "near")).map((a) => a.id));
  const here = new Set(animals.rows.filter(isHere).map((a) => a.id));
  const card = (h: Herd) => {
    const mine = members.rows.filter((m) => m.herd_id === h.id && here.has(m.stock_id));
    return <HerdCard key={h.id} herd={h} head={head.get(h.id) ?? 0} rest={use.failed ? null : mine.filter((m) => tired.has(m.stock_id)).length} hold={holds.failed ? null : mine.filter((m) => held.has(m.stock_id)).length} />;
  };
  const open = herds.rows.filter((h) => !h.archived_at), closed = herds.rows.filter((h) => h.archived_at);
  const failed = herds.failed || members.failed || animals.failed;
  return (
    <>
      <PageHeader title="Herds and pens" sub="Group your stock, move them, check them and log for everyone at once." />
      <StockNav current="herds" jobs={jobs} />
      {failed ? <ErrorState title="Your herds can't be read right now" body="Nothing is lost. Try again in a minute." /> : (
        <div className="grid gap-5">
          {(use.failed || holds.failed) && <ErrorState title="Rest and medicine counts can't be read right now" body="Open an animal to check before you use it." />}
          {open.length === 0 ? <EmptyState icon="flag" title="No open herds" body="Add a herd or pen below, then put animals in it or keep it as a count." />
            : <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{open.map(card)}</ul>}
          <Card pad={false}>
            <details open={open.length === 0}>
              <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Add a herd</summary>
              <div className="p-4 pt-0"><HerdForm uses={words.lists.use} barns={barns} /></div>
            </details>
          </Card>
          {closed.length > 0 && (
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Closed herds ({closed.length})</summary>
              <ul className="mt-2 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{closed.map(card)}</ul>
            </details>
          )}
        </div>
      )}
    </>
  );
}
