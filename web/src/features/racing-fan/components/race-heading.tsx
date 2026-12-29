import { longDate, timeIn, ymdIn } from "@/lib/care-dates";
import { Badge } from "@core/ui/badge";
import { PageHeader } from "@core/ui/page-header";
import { PHASES, raceFacts, raceName, type Phase, type Race } from "../domain/race";

/** `horses` is null when they didn't load. The race's name, when it runs, what kind it is and whether picks are open. */
export function RaceHeading({ race, phase, horses, tz }: { race: Race; phase: Phase; horses: number | null; tz: string }) {
  const day = race.starts_at ? ymdIn(race.starts_at, tz) : race.race_date;
  const facts = [longDate(day), race.starts_at && `${race.source === "show" ? "Picks close" : "Post time"} ${timeIn(race.starts_at, tz)}`, raceFacts(race), horses !== null && `${horses} ${horses === 1 ? "horse" : "horses"}`];
  return <PageHeader title={raceName(race)} sub={facts.filter(Boolean).join(" · ")} action={<Badge tone={PHASES[phase].tone}>{PHASES[phase].label}</Badge>} />;
}
