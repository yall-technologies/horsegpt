import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { ResultsTabs } from "@/components/results/results-tabs";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { readLiveFlag } from "@core/policy/live-flag";
import { SHOWN_NEW } from "../config/limits";
import { unfollow } from "../actions/unfollow";
import { updateFollow } from "../actions/update-follow";
import { myFollows, type Follow } from "../data/members";
import { newsOf, type News } from "../data/follow-news";
import { FOLLOW_KIND, followHref } from "../domain/follow";

type Row = { f: Follow; fresh: News[]; last: News | null; failed: boolean };

async function look(f: Follow): Promise<Row> {
  const news = await newsOf(f);
  const seen = new Set(f.seen_keys);
  return { f, last: news?.[0] ?? null, failed: !news, fresh: (news ?? []).filter((n) => !seen.has(n.key)) };
}

const Item = ({ n }: { n: News }) => <Link href={n.href} className="inline-flex min-h-12 items-center underline long-text">{n.words}</Link>;

function Followed({ row: { f, fresh, last, failed }, bell }: { row: Row; bell: boolean }) {
  const hidden = { kind: f.kind, src: f.src, ref: f.ref, id: f.id };
  return (
    <li className="grid gap-2 px-4 py-3 md:px-5">
      <p className="flex flex-wrap items-center gap-2"><Link href={followHref(f)} className="inline-flex min-h-12 items-center text-[17px] font-semibold underline long-text">{f.name}</Link>
        <span className="text-[14.5px] text-muted">{FOLLOW_KIND[f.kind]}</span>
        {fresh.length > 0 && <Badge tone="gold">{fresh.length} new</Badge>}</p>
      {failed ? <p className="text-muted">These results didn&apos;t load. Try again in a minute.</p>
        : fresh.length ? <ul className="grid gap-1">{fresh.slice(0, SHOWN_NEW).map((l, i) => <li key={i}><Item n={l} /></li>)}</ul>
        : last ? <p className="text-[15.5px]"><span className="text-muted">Latest:</span> <Item n={last} /></p> : <p className="text-muted">No results held yet.</p>}
      <div className="flex flex-wrap gap-2">
        {fresh.length > 0 && <ActionForm action={updateFollow} hidden={hidden} submit="Mark as seen" variant="secondary" />}
        {bell && <ActionForm key={String(f.alerts)} action={updateFollow} hidden={{ ...hidden, alerts: f.alerts ? "off" : "on" }} submit={f.alerts ? "Stop alerts" : "Alert me"} variant="secondary" />}
        <ActionForm action={unfollow} hidden={hidden} submit="Stop following" variant="ghost" />
      </div>
    </li>
  );
}

/** What I follow in the results, the ones with something new first. */
export async function FollowingPage() {
  const [mine, bell] = await Promise.all([myFollows(), readLiveFlag("results_follow_alerts")]);
  const rows = await Promise.all((mine ?? []).map(look));
  rows.sort((a, b) => b.fresh.length - a.fresh.length || a.f.name.localeCompare(b.f.name));
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <PageHeader title="Results I follow" sub="What is new since you last looked, for the horses, riders, shows, arenas, producers, sires and standings you follow." />
      <ResultsTabs current="following" />
      {!mine ? <ErrorState title="Your list didn't load" body="Try again in a minute." />
        : !rows.length ? <EmptyState icon="bell" title="You don't follow any results yet" body="Open a horse, rider, show, arena, sire or standings board and tap Follow." action={{ label: "Find results", href: "/results/find" }} />
        : <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="followed">{rows.map((r) => <Followed key={r.f.id} row={r} bell={bell} />)}</ul>}
    </div>
  );
}
