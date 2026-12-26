import Link from "next/link";
import { LoadFailed } from "@/components/social/states";
import { isUuid } from "@/lib/social-core";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { Tabs } from "@core/ui/tabs";
import { myPages } from "../data/contacts";
import { socialNumbers, type SocialNumbers } from "../data/numbers";
import { feedSwitches } from "../data/switches";
import { FeedFrame } from "./feed-frame";

const WEEK = 7;
const START = 30;
const SEASON = 90;
const SPANS = [WEEK, START, SEASON];
const MINUTE = 60;
const FIGURES: { label: string; of: (n: SocialNumbers) => number }[] = [
  { label: "People reached", of: (n) => n.reached }, { label: "New followers", of: (n) => n.new_followers }, { label: "Posts", of: (n) => n.posts }, { label: "Stories", of: (n) => n.stories },
  { label: "Reactions", of: (n) => n.reactions }, { label: "Comments", of: (n) => n.comments }, { label: "Saves", of: (n) => n.saves }, { label: "Minutes of video watched", of: (n) => Math.round(n.watched_seconds / MINUTE) },
];

/** How my posts, or a page's I run, did. Totals only: nobody is named. */
export async function InsightsPage({ searchParams }: { searchParams: Promise<{ page?: string; days?: string }> }) {
  const q = await searchParams, days = SPANS.find((d) => String(d) === q.days) ?? START;
  const [on, pages] = await Promise.all([feedSwitches(), myPages()]);
  if (!on.insights) return <FeedFrame title="My numbers"><EmptyState icon="gauge" title="Numbers are switched off right now" action={{ label: "Back to the feed", href: "/feed" }} /></FeedFrame>;
  const page = isUuid(q.page) ? pages.find((p) => p.id === q.page) ?? null : null;
  const r = await socialNumbers(page?.id ?? null, days), n = r.rows[0];
  const at = (id: string | null, d: number) => `/feed/insights?days=${d}${id ? `&page=${id}` : ""}`;
  return (
    <FeedFrame title={page ? `How ${page.name} is doing` : "How my posts are doing"} sub="Totals only. Your own looks and taps aren't counted.">
      {pages.length > 0 && <Tabs label="Whose posts" current={page?.id ?? "me"} items={[{ key: "me", label: "Me", href: at(null, days) }, ...pages.map((p) => ({ key: p.id, label: p.name, href: at(p.id, days) }))]} />}
      <Tabs label="How far back" current={String(days)} items={SPANS.map((d) => ({ key: String(d), label: `${d} days`, href: at(page?.id ?? null, d) }))} />
      {!n ? <LoadFailed what="your numbers" href={at(page?.id ?? null, days)} /> : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">{FIGURES.map((f) => <Card key={f.label} className="grid content-between gap-1"><dt className="text-[14.5px] text-muted">{f.label}</dt><dd className="num text-[26px] font-bold">{f.of(n).toLocaleString("en-US")}</dd></Card>)}</dl>
          <section aria-labelledby="top-h" className="grid gap-2">
            <h2 id="top-h" className="text-[18px]">Posts that did best</h2>
            {n.top.length === 0 ? <p className="text-muted">No post was seen in these {days} days yet.</p> : (
              <ol className="divide-y divide-line rounded-[16px] border border-line bg-card">
                {n.top.map((t) => <li key={t.id}><Link href={`/feed/${t.id}`} className="grid gap-0.5 px-4 py-3 text-ink no-underline hover:bg-soft"><span className="font-semibold long-text">{t.body || "Photo or video"}</span><span className="text-[14.5px] text-muted">{t.people} saw it · {t.reactions} reactions · {t.comments} comments · {t.saves} saves</span></Link></li>)}
              </ol>
            )}
          </section>
        </>
      )}
    </FeedFrame>
  );
}
