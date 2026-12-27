import Link from "next/link";
import { Badge } from "@core/ui/badge";
import type { League } from "../data/leagues";
import { GAMES, LEAGUE_PHASES, leaguePhase } from "../domain/league";
import { KINDS, datesWords } from "../domain/league-words";
import { todayThere } from "../domain/today-there";

/** One league, fan club or watch party in a list. */
export function LeagueCard({ league: l }: { league: League }) {
  const phase = LEAGUE_PHASES[leaguePhase(l, todayThere(l.tz))];
  const facts = [KINDS[l.kind], l.game && GAMES[l.game].name, datesWords(l), `${l.members} ${l.members === 1 ? "member" : "members"}`].filter(Boolean).join(" · ");
  return (
    <li>
      <Link href={`/race-picks/leagues/${l.id}`} className="grid h-full content-start gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink focus-visible:bg-side">
        <span className="font-bold long-text">{l.name}</span>
        <span className="text-[15px] text-muted long-text">{facts}</span>
        {l.starts_on && <span><Badge tone={phase.tone}>{phase.label}</Badge></span>}
      </Link>
    </li>
  );
}
