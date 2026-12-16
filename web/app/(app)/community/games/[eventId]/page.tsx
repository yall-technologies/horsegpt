import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, EmptyState, PageHeader, Tabs } from "@/components/ui";
import { FantasyPicker } from "@/components/community/game-forms";
import { BackLink, LoadFailed, NotOnYet } from "@/components/community/view";
import { place } from "@/lib/community";
import { fantasyBoard, fantasyEntries, fantasyResults, gameEvent, judgeClasses } from "@/lib/data/community-board";
import { leaderboard, ordinal, pointsByEntry } from "@/lib/fantasy";

export const metadata: Metadata = { title: "Show games" };

export default async function GameEventPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { eventId } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) notFound();
  const e = await gameEvent(eventId);
  if (!e) notFound();
  const today = new Date().toISOString().slice(0, 10);
  const started = e.starts_on <= today;
  const tab = sp.tab === "judge" || sp.tab === "board" || sp.tab === "fantasy" ? sp.tab : started ? "board" : "fantasy";
  const href = (t: string) => `/community/games/${eventId}?tab=${t}`;
  return (
    <div className="mx-auto max-w-5xl">
      <BackLink href="/community/games">All shows</BackLink>
      <PageHeader title={e.name} sub={[new Date(`${e.starts_on}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }), place(e.city, e.state)].filter(Boolean).join(" · ")}>
        <p className="mt-2">{started ? <Badge>Fantasy picks closed</Badge> : <Badge tone="teal">Fantasy picks close when the show starts</Badge>}</p>
      </PageHeader>
      <Tabs label="Games" current={tab} items={[
        { key: "fantasy", label: "My stable", href: href("fantasy") },
        { key: "board", label: "Standings", href: href("board") },
        { key: "judge", label: "Judge", href: href("judge") },
      ]} />
      {tab === "fantasy" && <Fantasy eventId={eventId} locked={started} />}
      {tab === "board" && <Board eventId={eventId} started={started} />}
      {tab === "judge" && <Judge eventId={eventId} />}
    </div>
  );
}

async function Fantasy({ eventId, locked }: { eventId: string; locked: boolean }) {
  const r = await fantasyEntries(eventId);
  if (r.state === "missing") return <NotOnYet what="Games" icon="flag" />;
  if (r.state === "error") return <LoadFailed what="The runs" href={`/community/games/${eventId}?tab=fantasy`} />;
  if (!r.rows.length) return <EmptyState icon="flag" title="No entries yet" body="Picks open when the show has entries. Check back closer to the day." />;
  return (
    <>
      <p className="mb-4 text-[15.5px] text-muted">{locked ? "The show has started, so picks are locked. See how your stable is doing on the leaderboard." : "Costs come from recent form: 10 points, plus 5 for each top-3 finish in the last year."}</p>
      <FantasyPicker eventId={eventId} entries={r.rows} locked={locked} />
    </>
  );
}

async function Board({ eventId, started }: { eventId: string; started: boolean }) {
  const [teams, results, entries] = await Promise.all([fantasyBoard(eventId), fantasyResults(eventId), fantasyEntries(eventId)]);
  if (teams.state === "missing") return <NotOnYet what="Games" icon="flag" />;
  if (teams.state === "error" || results.state === "error") return <LoadFailed what="The leaderboard" href={`/community/games/${eventId}?tab=board`} />;
  const pts = pointsByEntry(results.rows.map((r) => ({ entryId: r.entry_id, goRound: r.go_round, place: r.place, noTimeCode: r.no_time_code })));
  const board = leaderboard(teams.rows.map((t) => ({ userId: t.user_id, name: t.name, picks: t.picks, mine: t.mine })), pts);
  const names = new Map(entries.rows.map((x) => [x.entry_id, x.horse_name ?? "Horse"]));
  if (!board.length) return <EmptyState icon="ribbon" title="No stables yet" body={started ? "No one picked a stable for this show." : "Pick your stable before the show starts."} action={!started ? { label: "Pick my stable", href: `/community/games/${eventId}?tab=fantasy` } : undefined} />;
  return (
    <>
      {!started && <p className="notice mb-4">Everyone&rsquo;s stables show here once the show starts. For now you only see yours.</p>}
      {started && results.rows.length === 0 && <p className="mb-4 text-muted">Points appear as official results are posted.</p>}
      <ol className="grid gap-2" aria-label="Leaderboard">
        {board.map((t) => (
          <li key={t.userId} className={`flex flex-wrap items-center gap-3 rounded-[14px] border p-3.5 ${t.mine ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
            <span className="w-12 shrink-0 text-[17px] font-bold">{ordinal(t.rank)}</span>
            <span className="grid min-w-0 flex-1 basis-48">
              <span className="font-semibold">{t.name}{t.mine && " (you)"}</span>
              <span className="truncate text-[14.5px] text-muted">{t.picks.map((p) => `${names.get(p) ?? "Horse"}${pts.get(p) ? ` ${pts.get(p)}` : ""}`).join(", ")}</span>
            </span>
            <span className="text-[17px] font-bold">{t.points} pts</span>
          </li>
        ))}
      </ol>
      <Card tone="cream" className="mt-5 text-[15px]">Points per run: 1st 10, 2nd 8, 3rd 6, 4th 5, 5th 4, 6th 3, 7th 2, 8th 1, any other clean run 1. No time or disqualified: 0. Every go-round counts.</Card>
    </>
  );
}

async function Judge({ eventId }: { eventId: string }) {
  const r = await judgeClasses(eventId);
  if (r.state === "missing") return <NotOnYet what="Games" icon="flag" />;
  if (r.state === "error") return <LoadFailed what="The classes" href={`/community/games/${eventId}?tab=judge`} />;
  if (!r.rows.length) return <EmptyState icon="flag" title="No classes yet" body="Classes show here when the producer adds them." />;
  return (
    <ul className="grid gap-3 md:grid-cols-2" aria-label="Classes">
      {r.rows.map((c) => (
        <li key={c.id}>
          <Link href={`/community/games/${eventId}/judge/${c.id}`} className="grid gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
            <span className="text-[17px] font-bold">{c.name}</span>
            <span className="text-[15px] text-muted">{[c.discipline, `${c.runs} runs`, `you scored ${c.scored}`].filter(Boolean).join(" · ")}</span>
            <span className="pt-1">{c.results_in ? <Badge tone="ok">Results in: compare</Badge> : <Badge tone="teal">Open for your scores</Badge>}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
