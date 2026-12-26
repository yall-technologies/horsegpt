import { notFound } from "next/navigation";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { oneLeague } from "../data/leagues";
import { LEAGUE_PHASES, leaguePhase } from "../domain/league";
import { KINDS, datesWords } from "../domain/league-words";
import { ClubRaces } from "./club-races";
import { LeagueJoin } from "./league-join";
import { LeagueLinks } from "./league-links";
import { LeagueRules } from "./league-rules";
import { LeagueTable } from "./league-table";
import { RaceFrame } from "./race-frame";

export async function LeaguePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ show?: string }> }) {
  const [{ id }, { show }] = await Promise.all([params, searchParams]);
  const { state, league: l, role } = await oneLeague(id);
  if (state === "none") notFound();
  if (!l) return (
    <RaceFrame title="League" tab="leagues">
      {state === "missing" ? <EmptyState icon="ribbon" title="Leagues aren't switched on yet" body="Nothing was lost. Try again later." /> : <ErrorState title="This didn't load" body="Try again in a minute." />}
    </RaceFrame>
  );
  if (!(await readLiveFlag(l.kind === "league" ? "race_leagues" : "race_clubs"))) return (
    <RaceFrame title={l.name} tab="leagues">
      <EmptyState icon="ribbon" title="This is switched off right now" body="The group and its chat are still there." action={{ label: "Open the group", href: `/groups/${l.slug}` }} />
    </RaceFrame>
  );
  const today = todayIn(await getTz()), phase = leaguePhase(l, today);
  return (
    <RaceFrame title={l.name} tab="leagues" sub={[KINDS[l.kind], datesWords(l)].filter(Boolean).join(" · ")}>
      {l.starts_on && <p><Badge tone={LEAGUE_PHASES[phase].tone}>{LEAGUE_PHASES[phase].label}</Badge></p>}
      {l.about && <p className="long-text">{l.about}</p>}
      {!role && <LeagueJoin league={l} />}
      <LeagueLinks league={l} role={role} over={phase === "over"} />
      {l.kind === "league" && <><LeagueRules league={l} /><LeagueTable league={l} today={today} show={show === "1"} /></>}
      {l.kind === "club" && l.fan_kind && l.fan_name && <ClubRaces kind={l.fan_kind} name={l.fan_name} />}
    </RaceFrame>
  );
}
