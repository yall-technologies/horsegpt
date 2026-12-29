import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { buttonClass } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { myPickDays, myScores, mySettings } from "../data/me";
import { lockMinutes } from "../data/numbers";
import { GameSettings } from "./game-settings";
import { HiddenResults } from "./hidden-results";
import { MyResults } from "./my-results";
import { OpenPicks } from "./open-picks";
import { PastPicks } from "./past-picks";
import { RaceFrame } from "./race-frame";

const clock = () => new Date().getTime();

export async function MyGamePage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const [{ show }, scores, picked, settings, tz, lock, soon] = await Promise.all([
    searchParams, myScores(), myPickDays(), mySettings(), getTz(), lockMinutes(), readLiveFlag("race_soon_notices"),
  ]);
  const today = todayIn(tz), days = picked.rows.map((p) => p.day), hidden = settings.hide_results && show !== "1";
  const scored = new Set(scores.rows.map((s) => s.card_id));
  const waiting = [...picked.rows].sort((a, b) => b.day.localeCompare(a.day)).map((p) => p.card_id).filter((id) => !scored.has(id));
  const none = !scores.rows.length && !picked.rows.length, failed = scores.state === "error" || picked.state !== "ok";
  return (
    <RaceFrame title="My game" tab="me" sub="Your points, streaks and picks."
      action={none || failed || hidden ? undefined : <a href="/race-picks/me/csv" download className={buttonClass("secondary", "sm")}>Download my picks</a>}>
      {scores.state === "missing" ? <EmptyState icon="flag" title="My game isn't switched on yet" body="Nothing was lost. Try again later." />
        : failed ? <ErrorState title="Your picks didn't load" body="Try again in a minute." />
        : (
          <>
            {none ? <EmptyState icon="flag" title="No picks yet" body="Pick a winner in a race and your game starts here." action={{ label: "See the races", href: "/race-picks" }} />
              : (
                <>
                  {hidden ? <HiddenResults days={days} today={today} href="/race-picks/me?show=1" /> : <MyResults scores={scores.rows} days={days} today={today} />}
                  <OpenPicks ids={waiting} facts={{ today, tz, lock, now: clock() }} />
                  {scores.rows.length > 0 && <PastPicks scores={scores.rows} hidden={hidden} />}
                </>
              )}
            {settings.state === "ok" ? <GameSettings settings={settings} soon={soon} />
              : <ErrorState title="Your settings didn't load" body="What you chose is kept. Reload the page to change it." />}
          </>
        )}
    </RaceFrame>
  );
}
