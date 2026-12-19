import Link from "next/link";
import type { Metadata } from "next";
import { after } from "next/server";
import { listNews, NEWS_PAGE, refreshNews, type NewsItem } from "@/lib/data/news";
import type { Loaded } from "@core/data/safe";
import { pickSponsor, sponsorCards } from "@/lib/data/services";
import { getMe } from "@core/supabase/server";
import { afterCapCursor, capPerSource, isTopic, LATEST_PER_SOURCE, NEWS_TOPICS, TOPIC_LABEL } from "@/lib/news-core";
import { ButtonLink, EmptyState, PageHeader, Tabs, cx } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { NewsCard } from "@/components/news/news-card";
import { SponsoredCard } from "@/components/sponsors/sponsored-card";

export const metadata: Metadata = { title: "News" };

type Show = "latest" | "following" | "podcasts";

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ show?: string; topic?: string; source?: string; before?: string; p1?: string }> }) {
  const sp = await searchParams;
  const show: Show = sp.show === "following" ? "following" : sp.show === "podcasts" ? "podcasts" : "latest";
  const topic = isTopic(sp.topic) ? sp.topic : null;
  const source = sp.source && /^[0-9a-f-]{36}$/i.test(sp.source) ? sp.source : null;
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;
  const opts = { scope: show === "following" ? "following" as const : "all" as const, topic, source, podcasts: show === "podcasts", before };
  // Latest, all topics: page 1 shows at most LATEST_PER_SOURCE stories per source. Stories pushed off page 1 open page 2
  // (p1=1: page 2 leaves out what page 1 showed). Nothing is dropped or hidden.
  const capped = show === "latest" && !topic && !source;
  const afterP1 = capped && !!before && sp.p1 === "1";
  type Older = { before: string; p1: boolean } | null;
  const shape = async (raw: Loaded<NewsItem>): Promise<{ news: Loaded<NewsItem>; older: Older }> => {
    if (raw.state !== "ok") return { news: raw, older: null };
    if (capped && !before) {
      const shown = capPerSource(raw.rows, LATEST_PER_SOURCE, NEWS_PAGE);
      if (raw.rows.length <= shown.length && shown.length < NEWS_PAGE) return { news: { ...raw, rows: shown }, older: null };
      const at = afterCapCursor(raw.rows, shown), last = shown.at(-1)?.published_at ?? null;
      return { news: { ...raw, rows: shown }, older: at ? { before: at, p1: at !== last } : null };
    }
    let rows = raw.rows, floor: string | null = null; // floor: oldest story page 1 showed; until past it, leave page 1's stories out
    if (afterP1) {
      const first = capPerSource((await listNews({ ...opts, before: null, wide: true })).rows, LATEST_PER_SOURCE, NEWS_PAGE);
      const ids = new Set(first.map((r) => r.id));
      floor = first.at(-1)?.published_at ?? null;
      rows = rows.filter((r) => !ids.has(r.id));
    }
    rows = rows.slice(0, NEWS_PAGE);
    const last = rows.length >= NEWS_PAGE ? rows.at(-1)?.published_at ?? null : null;
    return { news: { ...raw, rows }, older: last ? { before: last, p1: !!floor && Date.parse(last) > Date.parse(floor) } : null };
  };
  const load = async () => shape(await listNews(capped ? { ...opts, wide: true } : opts));
  let { news, older } = await load();
  // First visit (nothing read yet): read the feeds now. Otherwise refresh due feeds after the page is sent.
  if (news.state === "ok" && news.rows.length === 0 && show === "latest" && !topic && !source && !before) {
    if (await refreshNews()) ({ news, older } = await load());
  } else if (news.state === "ok") {
    after(() => refreshNews());
  }
  const [me, sponsors] = await Promise.all([getMe(), sponsorCards()]);
  const sponsor = pickSponsor(sponsors.rows, me?.userId ?? "news");
  const now = new Date().getTime();
  const q = (extra: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const all = { show: show === "latest" ? null : show, topic, source, ...extra };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/news?${s}` : "/news";
  };
  const olderHref = older ? q({ before: older.before, p1: older.p1 ? "1" : null }) : null;

  return (
    <div className="mx-auto grid max-w-[720px] gap-1">
      <PageHeader title="News" sub="Headlines from horse magazines and podcasts. Tap a headline to read it on their site."
        action={<ButtonLink href="/news/sources" icon="settings" className="max-md:hidden">Topics and sources</ButtonLink>} />
      <ButtonLink href="/news/sources" icon="settings" className="mb-2 w-full md:hidden">Topics and sources</ButtonLink>
      <Tabs label="Which news" current={show} items={[
        { key: "latest", label: "Latest", href: topic ? `/news?topic=${topic}` : "/news" },
        { key: "following", label: "Following", href: `/news?show=following${topic ? `&topic=${topic}` : ""}` },
        { key: "podcasts", label: "Podcasts", href: `/news?show=podcasts${topic ? `&topic=${topic}` : ""}` },
      ]} />
      <nav aria-label="Topics" className="-mx-1 mb-4 overflow-x-auto">
        <ul className="flex min-w-max gap-2 px-1">
          <li><Link href={q({ topic: null, source: null })} aria-current={!topic ? "page" : undefined}
            className={cx("inline-flex min-h-11 items-center rounded-full border-[1.5px] px-4 text-[15px] font-medium no-underline",
              !topic ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink")}>All topics</Link></li>
          {NEWS_TOPICS.map(([k, l]) => (
            <li key={k}><Link href={q({ topic: k })} aria-current={topic === k ? "page" : undefined}
              className={cx("inline-flex min-h-11 items-center rounded-full border-[1.5px] px-4 text-[15px] font-medium no-underline",
                topic === k ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink")}>{l}</Link></li>
          ))}
        </ul>
      </nav>

      {news.state === "missing" ? (
        <EmptyState icon="newsfeed" title="News isn't switched on yet"
          body="Headlines from horse magazines and podcasts will show here, with a link to read each story on their site." />
      ) : news.state === "error" ? (
        <LoadFailed what="the news" href={q({})} />
      ) : news.rows.length === 0 ? (
        before ? (
          <EmptyState icon="newsfeed" title="No older headlines" body="You've seen everything we keep." action={{ label: "Back to the newest", href: q({ before: null }) }} />
        ) : show === "following" ? (
          <EmptyState icon="newsfeed" title="Pick what you want to follow"
            body="Follow topics like barrel racing or horse health, or follow a magazine or podcast. Their headlines show here."
            action={{ label: "Choose topics and sources", href: "/news/sources" }} />
        ) : (
          <EmptyState icon="newsfeed" title={source ? "No headlines from this source yet" : topic ? `No ${(TOPIC_LABEL[topic] ?? "").toLowerCase()} headlines yet` : show === "podcasts" ? "No podcast episodes yet" : "No headlines yet"}
            body="We're checking the magazine and podcast feeds. New stories show up here within half an hour."
            action={topic || source ? { label: "See all topics", href: show === "latest" ? "/news" : `/news?show=${show}` } : undefined} />
        )
      ) : (
        <>
          {before && <Link href={q({ before: null })} className="mb-2 inline-flex min-h-12 items-center font-semibold">Back to the newest headlines</Link>}
          <ul className="grid gap-4" aria-label="Headlines">
            {news.rows.map((n, i) => (
              <li key={n.id} className="grid gap-4">
                <NewsCard item={n} now={now} />
                {i === 4 && sponsor && <SponsoredCard sponsor={sponsor} />}
              </li>
            ))}
          </ul>
          {news.rows.length < 5 && sponsor && <div className="mt-4"><SponsoredCard sponsor={sponsor} /></div>}
          {olderHref && (
            <Link href={olderHref}
              className="mt-4 inline-flex min-h-12 items-center justify-center rounded-[12px] border-[1.5px] border-line font-semibold text-ink no-underline hover:bg-soft">
              Show older headlines
            </Link>
          )}
          <p className="mt-4 text-[14px] text-muted">
            HorseGPT shows only headlines and short summaries, with a link to each story. <Link href="/sponsors">About sponsors</Link>.
          </p>
        </>
      )}
    </div>
  );
}
