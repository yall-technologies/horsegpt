import { ButtonLink } from "@core/ui/button";
import { raceNumbers } from "../data/numbers";
import { MyStreaks } from "./my-streaks";

/** For a member who hides results, or whose settings didn't load: a way to show them, and only the streak that gives nothing away. */
export async function HiddenResults({ days, today, href }: { days: string[]; today: string; href: string }) {
  const rules = await raceNumbers(["race_saver_days", "race_savers_max"]);
  return (
    <>
      <div className="grid justify-items-start gap-2 rounded-[16px] border border-line bg-card p-4">
        <p>Your results are hidden. Points, winners, level and badges show when you ask.</p>
        <ButtonLink href={href} variant="primary">Show my results</ButtonLink>
      </div>
      <MyStreaks scores={null} days={days} today={today} saver={rules ? { every: rules.race_saver_days, most: rules.race_savers_max } : null} />
    </>
  );
}
