import Link from "next/link";
import { isYmd, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { EmptyState } from "@core/ui/empty-state";
import { oneLeague } from "../data/leagues";
import { KINDS, isKind, nextDates, presets } from "../domain/league-words";
import { RaceFrame } from "./race-frame";
import { StartLeagueForm, type LeagueStart } from "./start-league-form";

type Asked = { kind?: string; date?: string; from?: string; to?: string; track?: string; last?: string };
const day = (s: string | undefined) => (isYmd(s) ? s : undefined);

/** The last season's settings, moved on to the days after it. Only for who runs it. */
async function fromLast(id: string): Promise<LeagueStart> {
  const { league: l, role } = await oneLeague(id);
  if (!l || (role !== "owner" && role !== "admin")) return {};
  const dates = l.starts_on && l.ends_on ? nextDates(l.starts_on, l.ends_on) : {};
  return { name: l.name, about: l.about ?? undefined, open: l.join_rule === "open", game: l.game ?? undefined, lives: l.lives, track: l.track ?? undefined, discipline: l.discipline ?? undefined, last: l.id, ...dates };
}

export async function StartLeaguePage({ searchParams }: { searchParams: Promise<Asked> }) {
  const q = await searchParams;
  const kind = isKind(q.kind) ? q.kind : "league";
  const frame = (c: React.ReactNode) => <RaceFrame title={`Start a ${KINDS[kind].toLowerCase()}`} tab="leagues">{c}</RaceFrame>;
  if (!(await readLiveFlag(kind === "league" ? "race_leagues" : "race_clubs")))
    return frame(<EmptyState icon="ribbon" title="This is switched off right now" body="You can still join in with your picks." action={{ label: "See the races", href: "/race-picks" }} />);
  const [last, today] = await Promise.all([q.last && kind === "league" ? fromLast(q.last) : ({} as LeagueStart), getTz().then(todayIn)]);
  const start: LeagueStart = { ...last, from: day(q.from) ?? day(q.date) ?? last.from, to: day(q.to) ?? last.to, track: q.track ?? last.track };
  return frame(
    <div className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      {kind === "league" && (
        <nav aria-label="Ready-made dates" className="flex flex-wrap gap-2">
          {presets(today).map((p) => (
            <Link key={p.label} href={`/race-picks/leagues/new?${new URLSearchParams({ kind, from: p.from, to: p.to, ...(start.track ? { track: start.track } : {}), ...(q.last ? { last: q.last } : {}) })}`}
              aria-current={start.from === p.from && start.to === p.to ? "true" : undefined}
              className="inline-flex min-h-12 items-center rounded-full border-[1.5px] border-line px-4 font-semibold text-ink no-underline hover:bg-soft aria-[current]:border-ink aria-[current]:bg-soft">
              {p.label}
            </Link>
          ))}
        </nav>
      )}
      <StartLeagueForm key={`${kind} ${start.from ?? ""} ${start.to ?? ""}`} kind={kind} start={start} />
    </div>,
  );
}
