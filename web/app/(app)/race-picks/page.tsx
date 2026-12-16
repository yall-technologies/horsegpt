import type { Metadata } from "next";
import Link from "next/link";
import { NoBets } from "@/components/racing/no-bets";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { addDays, longDate, todayIn } from "@/lib/care-dates";
import { getLeaderboard, listCards, type RaceCard } from "@/lib/data/racing";
import { POINTS } from "@/lib/race-picks";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Race picks" };

const SURFACE: Record<string, string> = { dirt: "Dirt", turf: "Turf", synthetic: "Synthetic", other: "Other surface" };
const STATUS = { open: ["Picks open", "teal"], closed: ["Picks closed", "neutral"], official: ["Results in", "ok"] } as const;

// Race cards members added, and the picks leaderboard. Picks only: HorseGPT doesn't take bets.
export default async function Racing({ searchParams }: { searchParams: Promise<{ tab?: string; deleted?: string }> }) {
  const sp = await searchParams;
  const tab = sp.tab === "leaders" ? "leaders" : "races";
  const today = todayIn(await getTz());
  const cards = await listCards({ from: addDays(today, -60) });
  const off = cards.state === "missing";
  if (off) {
    return (
      <>
        <PageHeader title="Race picks" sub="Read the race cards, post your picks with a short note, and see who picks best." />
        <EmptyState icon="flag" title="Race picks aren't switched on yet" body="Nothing is lost. It opens here as soon as it's ready." action={{ label: "Back to Events", href: "/events" }} />
      </>
    );
  }
  return (
    <>
      <PageHeader title="Race picks" sub="Read the race cards, post your picks with a short note, and see who picks best."
        action={<ButtonLink href="/race-picks/new" variant="primary" icon="plus">Add a race</ButtonLink>} />
      <NoBets />
      <Tabs label="Race picks" current={tab} items={[
        { key: "races", label: "Races", href: "/race-picks" },
        { key: "leaders", label: "Leaderboard", href: "/race-picks?tab=leaders" },
      ]} />
      {sp.deleted && <p role="status" className="mb-4 rounded-[12px] border border-line bg-ok-soft px-3 py-2">The race was deleted.</p>}
      {tab === "races" ? <Races today={today} r={cards} /> : <Leaders />}
    </>
  );
}

function Races({ today, r }: { today: string; r: Awaited<ReturnType<typeof listCards>> }) {
  if (r.state === "error") return <ErrorState title="Races didn't load." body="It may be a weak signal. Reload the page to try again." />;
  if (r.state === "missing" || r.rows.length === 0) {
    return <EmptyState icon="flag" title={r.state === "missing" ? "Race picks aren't switched on yet" : "No races yet"}
      body="Add a race card from the program or a CSV file, then everyone can post picks." action={{ label: "Add a race", href: "/race-picks/new" }} />;
  }
  const upcoming = r.rows.filter((c) => c.race_date >= today).sort((a, b) => a.race_date.localeCompare(b.race_date) || a.race_no - b.race_no);
  const past = r.rows.filter((c) => c.race_date < today);
  return (
    <div className="grid gap-6">
      {upcoming.length > 0 && <CardList title="Today and coming up" cards={upcoming} today={today} />}
      {past.length > 0 && <CardList title="Past races" cards={past} today={today} />}
    </div>
  );
}

function CardList({ title, cards, today }: { title: string; cards: RaceCard[]; today: string }) {
  return (
    <section aria-label={title} className="grid gap-3">
      <h2 className="text-[19px]">{title}</h2>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => {
          const [label, tone] = STATUS[c.status] ?? STATUS.open;
          return (
            <li key={c.id}>
              <Link href={`/race-picks/${c.id}`} className="flex h-full gap-3.5 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink focus-visible:bg-side">
                <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-lg font-bold">{c.race_no}</span>
                <span className="grid min-w-0 gap-1">
                  <span className="font-bold long-text">{c.track}, race {c.race_no}</span>
                  <span className="text-[15px] text-muted">{c.race_date === today ? "Today" : longDate(c.race_date)} · {[c.distance, SURFACE[c.surface], c.race_type].filter(Boolean).join(" · ")}</span>
                  <span><Badge tone={tone}>{label}</Badge></span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

async function Leaders() {
  const lb = await getLeaderboard(90);
  if (lb.state === "error") return <ErrorState title="The leaderboard didn't load." body="Reload the page to try again." />;
  if (lb.lines.length === 0) {
    return <EmptyState icon="ribbon" title="No scored picks yet" body="When a race's results are in, every pick on it is scored and shows up here." action={{ label: "See the races", href: "/race-picks" }} />;
  }
  return (
    <section aria-label="Leaderboard" className="grid gap-3">
      <p className="text-[15px] text-muted">Last 90 days. Points: win {POINTS.win}, place {POINTS.place}, show {POINTS.show}, exacta in order {POINTS.exacta}.</p>
      <ol className="grid gap-2">
        {lb.lines.map((l) => (
          <li key={l.userId} className={`flex items-center gap-3 rounded-[14px] border px-4 py-3 ${l.isMe ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
            <span className="w-8 text-center text-lg font-bold" aria-label={`Rank ${l.rank}`}>{l.rank}</span>
            <span className="min-w-0 flex-1">
              <span className="font-semibold">{l.who}</span>{l.isMe && <span className="ml-2"><Badge tone="teal">You</Badge></span>}
              <span className="block text-[14px] text-muted">{l.races} {l.races === 1 ? "race" : "races"} · {l.winHits} {l.winHits === 1 ? "winner" : "winners"} · {l.exactaHits} exacta{l.exactaHits === 1 ? "" : "s"}</span>
            </span>
            <span className="flex items-center gap-1 text-lg font-bold"><Icon name="ribbon" className="text-teal" />{l.points}<span className="sr-only"> points</span></span>
          </li>
        ))}
      </ol>
    </section>
  );
}
