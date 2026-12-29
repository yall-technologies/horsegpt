import Link from "next/link";
import { ErrorState } from "@core/ui/error-state";
import { getTz } from "@core/config/tz";
import { todayIn, ymdIn } from "@/lib/care-dates";
import { money } from "@/lib/producer-core";
import { readRows } from "../data/call";
import { closesIn, startsIn, todos, type Countdown, type TodayRow } from "../domain/today-todo";
import { cardClass, linkClass } from "./section";

const When = ({ c }: { c: Countdown }) => <span><span>{c.words}</span>{c.days !== undefined && <> <span className="num">{c.days}</span> <span>{c.unit}</span></>}</span>;

/** What each event the member runs needs today. Shows nothing when there is no event coming up. */
export async function TodayCards() {
  const [r, tz] = await Promise.all([readRows<TodayRow>("producer_today"), getTz()]);
  if (r.failed) return <ErrorState title="Today's list can't be read right now" body="Nothing is lost. Try again in a minute." />;
  if (!r.rows.length) return null;
  const today = todayIn(tz);
  const now = new Date();
  return (
    <section aria-labelledby="today-h" className="grid gap-3">
      <h2 id="today-h">Today</h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {r.rows.map((e) => <li key={e.event_id}><TodayCard e={e} today={today} closesOn={e.closes_at && new Date(e.closes_at) > now ? ymdIn(new Date(e.closes_at), tz) : null} /></li>)}
      </ul>
    </section>
  );
}

function TodayCard({ e, today, closesOn }: { e: TodayRow; today: string; closesOn: string | null }) {
  const base = `/producer/events/${e.event_id}`;
  const list = todos(e, today);
  const closes = closesIn(today, closesOn);
  return (
    <article aria-labelledby={`today-${e.event_id}`} className={`${cardClass} h-full content-start`}>
      <h3 id={`today-${e.event_id}`} className="long-text"><Link href={base} className="underline">{e.event_name}</Link></h3>
      <p className="flex flex-wrap gap-x-3 text-[15px] text-muted"><When c={startsIn(today, e.starts_on)} />{closes && <When c={closes} />}</p>
      <p>
        <Link href={`${base}?tab=entries`} className={`${linkClass} inline-flex min-h-11 items-center gap-1`}>
          <span className="num">{Number(e.entries)}</span> <span>{Number(e.entries) === 1 ? "entry" : "entries"}</span>
        </Link>
        {Number(e.new_entries) > 0 && <span className="text-[15px]"> (<span className="num">{Number(e.new_entries)}</span> <span>new since yesterday</span>)</span>}
      </p>
      <p className="text-[15px]"><span>Money taken:</span> <span className="num">{money(e.taken_cents)}</span>. <span>Entry fees due:</span> <span className="num">{money(e.due_cents)}</span></p>
      {!list.length ? <p className="font-semibold">Nothing to do right now.</p> : (
        <ul aria-label="To do" className="grid">
          {list.map((t) => (
            <li key={t.words}>
              <Link href={`${base}${t.to}`} className={`${linkClass} inline-flex min-h-11 items-center gap-1`}>
                <span className="num">{t.cents !== undefined ? money(t.cents) : t.count}</span> <span>{t.words}</span><span className="sr-only">: {e.event_name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
