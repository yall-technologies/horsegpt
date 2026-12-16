import type { Metadata } from "next";
import Link from "next/link";
import { LearnTabs, LoadFailed, NotOnYet } from "@/components/learn/parts";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { listFeeds, type Feed } from "@/lib/data/learn";
import { fetchFeed } from "@/lib/learn/fetch-feed";
import type { FeedItem } from "@/lib/learn/feed";
import { getMe } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "News and podcasts" };

const KIND_LABEL = { news: "News", magazine: "Magazines", podcast: "Podcasts" } as const;
const when = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days < 1) return "Today";
  if (days < 2) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" }).format(d);
};

type Row = FeedItem & { feed: Feed };

// Headlines from the public feeds an admin picked. Headline, date and a link to read it at the source; nothing else is copied.
export default async function NewsPage({ searchParams }: { searchParams: Promise<{ kind?: string; discipline?: string }> }) {
  const sp = await searchParams;
  const [feeds, me] = await Promise.all([listFeeds(), getMe()]);
  const kind = sp.kind === "news" || sp.kind === "magazine" || sp.kind === "podcast" ? sp.kind : "";
  const disciplines = [...new Set(feeds.rows.map((f) => f.discipline).filter(Boolean) as string[])].sort();
  const discipline = disciplines.includes(sp.discipline ?? "") ? sp.discipline! : "";
  const picked = feeds.rows.filter((f) => (!kind || f.kind === kind) && (!discipline || f.discipline === discipline));
  const fetched = await Promise.all(picked.map(async (f) => ({ feed: f, r: await fetchFeed(f.url, { max: 15 }) })));
  const rows: Row[] = fetched.flatMap(({ feed, r }) => r.items.map((it) => ({ ...it, feed })))
    .sort((a, b) => (b.published ?? "").localeCompare(a.published ?? "")).slice(0, 80);
  const down = fetched.filter((x) => x.r.error).map((x) => x.feed.title);
  const href = (o: { kind?: string; discipline?: string }) => {
    const p = new URLSearchParams();
    const v = { kind, discipline, ...o };
    if (v.kind) p.set("kind", v.kind);
    if (v.discipline) p.set("discipline", v.discipline);
    const s = p.toString();
    return s ? `/learn/news?${s}` : "/learn/news";
  };
  const chip = (on: boolean) => cx("inline-flex min-h-11 items-center rounded-full border-[1.5px] px-4 text-[15px] font-semibold no-underline",
    on ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink");
  return (
    <>
      <PageHeader title="Learn" sub="Headlines from horse news sites, magazines and podcasts. Tap one to read or listen at the source."
        action={me?.isAdmin ? <Link href="/learn/news/sources" className={buttonClass("secondary")}><Icon name="settings" />News sources</Link> : undefined} />
      <LearnTabs current="news" />
      {feeds.state === "missing" ? <NotOnYet what="News" /> : feeds.state === "error" ? <LoadFailed what="News" /> : feeds.rows.length === 0 ? (
        <EmptyState icon="globe" title="No news sources yet" body={me?.isAdmin ? "Add the RSS or podcast feeds of sites you trust, and their headlines show up here." : "An admin is picking news sites and podcasts. Check back soon."}
          action={me?.isAdmin ? { label: "Add a news source", href: "/learn/news/sources" } : undefined} />
      ) : (
        <>
          <nav aria-label="Kind" className="mb-2 flex flex-wrap gap-2">
            <Link href={href({ kind: "" })} aria-current={!kind ? "page" : undefined} className={chip(!kind)}>Everything</Link>
            {(["news", "magazine", "podcast"] as const).filter((k) => feeds.rows.some((f) => f.kind === k)).map((k) => (
              <Link key={k} href={href({ kind: k })} aria-current={kind === k ? "page" : undefined} className={chip(kind === k)}>{KIND_LABEL[k]}</Link>
            ))}
          </nav>
          {disciplines.length > 0 && (
            <nav aria-label="Discipline" className="mb-4 flex flex-wrap gap-2">
              <Link href={href({ discipline: "" })} aria-current={!discipline ? "page" : undefined} className={chip(!discipline)}>All disciplines</Link>
              {disciplines.map((d) => <Link key={d} href={href({ discipline: d })} aria-current={discipline === d ? "page" : undefined} className={chip(discipline === d)}>{d}</Link>)}
            </nav>
          )}
          {down.length > 0 && (
            <p role="status" className="mb-3 flex items-start gap-2 rounded-[12px] border border-gold-line bg-gold-soft p-3 text-[15px]">
              <Icon name="alert" className="mt-0.5 text-gold-ink" />{down.length === 1 ? `${down[0]} didn't answer just now.` : `${down.length} sources didn't answer just now.`} Their headlines will be back when they do.
            </p>
          )}
          {rows.length === 0 ? (
            <EmptyState icon="globe" title="No headlines right now" body="The sources didn't send any headlines. Try again in a little while." />
          ) : (
            <ul className="grid gap-2.5">
              {rows.map((r) => (
                <li key={`${r.feed.id}:${r.id}`} className="rounded-[14px] border border-line bg-card p-4">
                  <a href={r.link} target="_blank" rel="noopener noreferrer" className="text-[17px] font-semibold leading-snug text-ink underline decoration-line underline-offset-4 hover:decoration-teal">
                    {r.title}<span className="sr-only"> (opens {r.feed.title} in a new tab)</span>
                  </a>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14.5px] text-muted">
                    {r.audio || r.feed.kind === "podcast" ? <Badge tone="teal"><Icon name="speaker" size={14} />Episode</Badge> : null}
                    <span>{r.feed.title}</span>
                    {when(r.published) && <span>· {when(r.published)}</span>}
                    {r.feed.discipline && <span>· {r.feed.discipline}</span>}
                    <span className="inline-flex items-center gap-1">· {r.audio || r.feed.kind === "podcast" ? "Listen at the source" : "Read at the source"}<Icon name="arrowRight" size={14} /></span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
