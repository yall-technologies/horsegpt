import { longDate } from "@/lib/care-dates";
import { ButtonLink, buttonClass } from "@core/ui/button";
import { raceName, type Race } from "../domain/race";

/** Share it, ask about it, put it in a calendar, or see the rest of the day. */
export function RaceLinks({ race }: { race: Race }) {
  const said = `${raceName(race)}, ${longDate(race.race_date)}`;
  const share = new URLSearchParams({ text: `${said}. Make your pick on HorseGPT for fun and points: https://horsegpt.com/race-picks/${race.id}` });
  const ask = new URLSearchParams({ q: `Tell me about ${said} in race picks and the horses in it.` });
  const day = new URLSearchParams({ track: race.track, date: race.race_date });
  return (
    <nav aria-label="More for this race" className="flex flex-wrap gap-2">
      <ButtonLink href={`/feed/new?${share}`} size="sm" className="whitespace-normal!">Share to my feed</ButtonLink>
      <ButtonLink href={`/chat?${ask}`} size="sm" className="whitespace-normal!">Ask the AI about this race</ButtonLink>
      {race.starts_at && <a href={`/race-picks/${race.id}/ics`} className={buttonClass("secondary", "sm", "whitespace-normal!")}>Add to my calendar</a>}
      <ButtonLink href={`/race-picks/day?${day}`} size="sm" className="whitespace-normal!">All races this day</ButtonLink>
    </nav>
  );
}
