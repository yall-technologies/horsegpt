import Link from "next/link";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { Card } from "@core/ui/card";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { AddRaceForm } from "./add-race-form";
import { BackToRaces } from "./back-to-races";
import { NoBets } from "./no-bets";

export async function AddRacePage() {
  const [tz, shows] = await Promise.all([getTz(), readLiveFlag("race_shows")]);
  return (
    <div className="mx-auto grid max-w-[1000px] gap-4 [&>*]:min-w-0">
      <div>
        <BackToRaces />
        <PageHeader title="Add a race" sub="Copy the race from the program. Type the horses, paste them, or read a CSV file." />
        <NoBets />
      </div>
      {shows && <p><Link href="/race-picks/shows" className="inline-flex min-h-12 items-center underline">Picking at a show on HorseGPT? Open its classes instead</Link></p>}
      <Card><AddRaceForm today={todayIn(tz)} /></Card>
    </div>
  );
}
