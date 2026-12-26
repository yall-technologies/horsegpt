import { ResultsTabs } from "@/components/results/results-tabs";
import { addDays, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { BRIEF_SHOWN } from "../config/limits";
import { newsOf } from "../data/follow-news";
import { myFollows, type Follow } from "../data/members";
import { resultNumbers } from "../data/numbers";
import { briefOf, newsFor } from "../domain/news";
import { FollowBrief } from "./follow-brief";
import { Followed, type FollowedRow } from "./followed-row";

async function look(f: Follow): Promise<FollowedRow> {
  const got = await newsOf(f);
  const news = newsFor(got ?? [], f.tell);
  const seen = new Set(f.seen_keys);
  return { f, news, failed: !got, fresh: news.filter((n) => !seen.has(n.key)) };
}

/** What I follow in the results: the pinned ones first, then the ones with something new. */
export async function FollowingPage() {
  const [mine, bell, n, tz] = await Promise.all([myFollows(), readLiveFlag("results_follow_alerts"), resultNumbers(["results_brief_days"]), getTz()]);
  const rows = await Promise.all((mine ?? []).map(look));
  rows.sort((a, b) => Number(b.f.pinned) - Number(a.f.pinned) || b.fresh.length - a.fresh.length || a.f.name.localeCompare(b.f.name));
  const today = todayIn(tz);
  const brief = n ? briefOf(rows.map((r) => ({ name: r.f.name, quiet: r.f.quiet, news: r.news })), addDays(today, -n.results_brief_days), today, BRIEF_SHOWN) : [];
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <PageHeader title="Results I follow" sub="What is new since you last looked, for the horses, riders, shows, arenas, producers, sires and standings you follow." />
      <ResultsTabs current="following" />
      {n && <FollowBrief lines={brief} days={n.results_brief_days} />}
      {!mine ? <ErrorState title="Your list didn't load" body="Try again in a minute." />
        : !rows.length ? <EmptyState icon="bell" title="You don't follow any results yet" body="Open a horse, rider, show, arena, sire or standings board and tap Follow." action={{ label: "Find results", href: "/results/find" }} />
        : <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="followed">{rows.map((r) => <Followed key={r.f.id} row={r} bell={bell} />)}</ul>}
    </div>
  );
}
