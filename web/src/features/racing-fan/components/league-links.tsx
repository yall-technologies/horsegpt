import { ButtonLink } from "@core/ui/button";
import type { OneLeague } from "../data/leagues";

/** The group's own pages, and what to do next for this kind. */
export function LeagueLinks({ league: l, role, over }: { league: OneLeague; role: string | null; over: boolean }) {
  const runs = role === "owner" || role === "admin";
  const day = l.kind === "watch" && l.starts_on ? `/race-picks/day?${new URLSearchParams({ date: l.starts_on, ...(l.track ? { track: l.track } : {}) })}` : null;
  return (
    <div className="flex flex-wrap gap-2">
      {day && <ButtonLink href={day} variant="primary">See that day&rsquo;s races</ButtonLink>}
      {runs && over && l.kind === "league" && <ButtonLink href={`/race-picks/leagues/new?kind=league&last=${l.id}`} variant="primary">Start the next season</ButtonLink>}
      <ButtonLink href={`/groups/${l.slug}`}>Open the group</ButtonLink>
      {role && <ButtonLink href={`/groups/${l.slug}/chat`}>Group chat</ButtonLink>}
      {role && <ButtonLink href={`/groups/${l.slug}?show=members`}>Invite people</ButtonLink>}
    </div>
  );
}
