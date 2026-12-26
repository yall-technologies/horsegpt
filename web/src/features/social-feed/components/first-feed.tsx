import Link from "next/link";
import { listNews } from "@/lib/data/news";
import { searchEvents } from "@/lib/data/events";
import { dateRange } from "@/lib/events-core";
import { capPerSource } from "@/lib/news-core";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { NewsCard } from "@/components/news/news-card";

const STORIES = 6;
const PER_SOURCE = 2;
const EVENTS = 3;

/** For a member who follows nobody yet: the next events and today's horse news, from the News and Events screens' own lists. */
export async function FirstFeed({ now }: { now: Date }) {
  const today = todayIn(await getTz());
  const [news, events] = await Promise.all([listNews({ scope: "all", wide: true }), searchEvents({ from: today, limit: EVENTS })]);
  const stories = news.state === "ok" ? capPerSource(news.rows, PER_SOURCE, STORIES) : [];
  const next = events.rows.filter((e) => e.status !== "cancelled");
  return (
    <>
      <p className="my-2"><Link href="/feed?show=everyone" className="inline-flex min-h-12 items-center font-semibold underline">See what everyone is posting</Link></p>
      {next.length > 0 && (
        <section aria-labelledby="first-events" className="mb-6 grid gap-2">
          <h2 id="first-events">Coming up</h2>
          <ul className="grid gap-2">
            {next.map((e) => (
              <li key={e.id}><Link href={`/events/${e.slug}`} className="grid min-h-14 content-center rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
                <span className="font-semibold long-text">{e.name}</span>
                <span className="text-[15px] text-muted">{[dateRange(e.starts_on, e.ends_on), e.city, e.state].filter(Boolean).join(", ")}</span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}
      {stories.length > 0 && (
        <section aria-labelledby="first-news" className="grid gap-3">
          <h2 id="first-news">Horse news</h2>
          <ul className="grid gap-3">{stories.map((s) => <li key={s.id}><NewsCard item={s} now={now.getTime()} /></li>)}</ul>
          <Link href="/news" className="inline-flex min-h-12 items-center font-semibold underline">More news, and pick topics to follow</Link>
        </section>
      )}
    </>
  );
}
