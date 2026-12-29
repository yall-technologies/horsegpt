import Link from "next/link";
import { longDate, timeIn, ymdIn } from "@/lib/care-dates";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";
import { PHASES, closesAt, leftWords, phaseOf, raceFacts, raceName, type Race } from "../domain/race";

export type TileFacts = { today: string; tz: string; lock: number; now: number };

/** One race in a list: when, what, whether picks are open, and whether I picked. */
export function RaceTile({ race, picked, note, facts: { today, tz, lock, now } }: { race: Race; picked?: boolean; note?: string; facts: TileFacts }) {
  const phase = phaseOf(race, lock, now), end = closesAt(race, lock);
  const day = race.starts_at ? ymdIn(race.starts_at, tz) : race.race_date;
  return (
    <Link href={`/race-picks/${race.id}`} className="flex h-full gap-3.5 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink focus-visible:bg-side">
      <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-lg font-bold text-teal">
        {race.source === "show" ? <Icon name="ribbon" size={22} /> : race.race_no}
      </span>
      <span className="grid min-w-0 flex-1 content-start gap-1">
        <span className="font-bold long-text">{raceName(race)}</span>
        <span className="text-[15px] text-muted">{[day === today ? "Today" : longDate(day), race.starts_at && race.source === "typed" && timeIn(race.starts_at, tz), raceFacts(race)].filter(Boolean).join(" · ")}</span>
        {note && <span className="text-[15px] font-semibold long-text">{note}</span>}
        <span className="flex flex-wrap gap-2">
          <Badge tone={PHASES[phase].tone}>{phase === "open" && end ? `Closes in ${leftWords(end, now)}` : PHASES[phase].label}</Badge>
          {picked && <Badge tone="ok">You picked</Badge>}
        </span>
      </span>
    </Link>
  );
}
