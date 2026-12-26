import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { ResultsTabs } from "@/components/results/results-tabs";
import { day, historyHref, timeOrScore, usd } from "@/components/results/format";
import { placeLabel, resultsFor, type ResultLine } from "@/lib/data/results-read";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { readLiveFlag } from "@core/policy/live-flag";
import { SEEN_RUNS, SHOWN_NEW } from "../config/limits";
import { unfollow } from "../actions/unfollow";
import { updateFollow } from "../actions/update-follow";
import { myFollows, type Follow } from "../data/members";
import { runHref, runKey, runName } from "../domain/run-key";

type Row = { f: Follow; fresh: ResultLine[]; last: ResultLine | null; failed: boolean };

async function look(f: Follow): Promise<Row> {
  const got = await resultsFor(f.kind, f.src, f.ref, SEEN_RUNS);
  if (!got.ok) return { f, fresh: [], last: null, failed: true };
  const seen = new Set(f.seen_keys);
  return { f, last: got.data[0] ?? null, failed: false, fresh: got.data.filter((l) => { const n = runName(l); return n !== null && !seen.has(runKey(n)); }) };
}

function Run({ l }: { l: ResultLine }) {
  const n = runName(l);
  const words = [placeLabel(l.place), timeOrScore(l.time_sec, l.score), l.money ? usd(l.money) : null, l.event_name, day(l.event_date)].filter(Boolean).join(" · ");
  return n ? <Link href={runHref(n)} className="inline-flex min-h-12 items-center underline long-text">{words}</Link> : <span className="long-text">{words}</span>;
}

function Followed({ row: { f, fresh, last, failed }, bell }: { row: Row; bell: boolean }) {
  const hidden = { kind: f.kind, src: f.src, ref: f.ref, id: f.id };
  return (
    <li className="grid gap-2 px-4 py-3 md:px-5">
      <p className="flex flex-wrap items-center gap-2"><Link href={historyHref(f.kind, f.src, f.ref, f.name)} className="inline-flex min-h-12 items-center text-[17px] font-semibold underline long-text">{f.name}</Link>
        {fresh.length > 0 && <Badge tone="gold">{fresh.length} new</Badge>}</p>
      {failed ? <p className="text-muted">These results didn&apos;t load. Try again in a minute.</p>
        : fresh.length ? <ul className="grid gap-1">{fresh.slice(0, SHOWN_NEW).map((l, i) => <li key={i}><Run l={l} /></li>)}</ul>
        : last ? <p className="text-[15.5px]"><span className="text-muted">Last result:</span> <Run l={last} /></p> : <p className="text-muted">No results held yet.</p>}
      <div className="flex flex-wrap gap-2">
        {fresh.length > 0 && <ActionForm action={updateFollow} hidden={hidden} submit="Mark as seen" variant="secondary" />}
        {bell && <ActionForm key={String(f.alerts)} action={updateFollow} hidden={{ ...hidden, alerts: f.alerts ? "off" : "on" }} submit={f.alerts ? "Stop alerts" : "Alert me"} variant="secondary" />}
        <ActionForm action={unfollow} hidden={hidden} submit="Stop following" variant="ghost" />
      </div>
    </li>
  );
}

/** The horses and riders whose results I follow, the ones with something new first. */
export async function FollowingPage() {
  const [mine, bell] = await Promise.all([myFollows(), readLiveFlag("results_follow_alerts")]);
  const rows = await Promise.all((mine ?? []).map(look));
  rows.sort((a, b) => b.fresh.length - a.fresh.length || a.f.name.localeCompare(b.f.name));
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <PageHeader title="Results I follow" sub="New results of the horses and riders you follow, since you last looked." />
      <ResultsTabs current="following" />
      {!mine ? <ErrorState title="Your list didn't load" body="Try again in a minute." />
        : !rows.length ? <EmptyState icon="bell" title="You don't follow any results yet" body="Open a horse or rider and tap Follow results." action={{ label: "Find results", href: "/results/find" }} />
        : <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="followed">{rows.map((r) => <Followed key={r.f.id} row={r} bell={bell} />)}</ul>}
    </div>
  );
}
