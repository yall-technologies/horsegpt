import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { leagueList } from "../data/leagues";
import { LeagueList } from "./league-list";
import { RaceFrame } from "./race-frame";

export async function LeaguesPage() {
  const [leagues, clubs] = await Promise.all([readLiveFlag("race_leagues"), readLiveFlag("race_clubs")]);
  const frame = (c: React.ReactNode) => <RaceFrame title="Leagues" tab="leagues" sub="Play with friends, follow a horse or rider, or watch a race day together. Points only: no money and no prize.">{c}</RaceFrame>;
  if (!leagues && !clubs) return frame(<EmptyState icon="ribbon" title="Leagues are switched off right now" body="You can still make your picks." action={{ label: "See the races", href: "/race-picks" }} />);
  const [mine, open, today] = await Promise.all([leagueList(true), leagueList(false), getTz().then(todayIn)]);
  return frame(
    <>
      <div className="flex flex-wrap gap-2">
        {leagues && <ButtonLink href="/race-picks/leagues/new?kind=league" variant="primary" icon="plus">Start a league</ButtonLink>}
        {clubs && <ButtonLink href="/race-picks/leagues/new?kind=club">Start a fan club</ButtonLink>}
        {clubs && <ButtonLink href="/race-picks/leagues/new?kind=watch">Start a watch party</ButtonLink>}
      </div>
      <LeagueList id="mine-h" title="Mine" list={mine} today={today} empty={{ title: "You aren't in one yet", body: "Start one above, or join one below." }} />
      <LeagueList id="open-h" title="Open to join" list={open} today={today} empty={{ title: "None open right now", body: "Start one above and let others find it." }} />
    </>,
  );
}
