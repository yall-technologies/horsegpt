import Link from "next/link";
import { Card } from "@core/ui";
import type { EarnedQuestions, MyPlan } from "../domain/my-plan";

/** Questions used today, and the extra ones a member can earn. */
export function QuestionsToday({ mine, earned, noLimit }: { mine: MyPlan | null; earned: EarnedQuestions | null; noLimit: boolean }) {
  const cap = mine?.daily_cap ?? null;
  const used = mine?.questions_used_today ?? null;
  if (noLimit || cap == null || used == null) return null;
  const shown = Math.min(used, cap);
  return (
    <Card aria-labelledby="today-h" className="grid gap-3">
      <h2 id="today-h" className="text-[19px]">Your AI questions today</h2>
      <p><span className="text-[24px] font-bold tabular-nums">{shown}</span> <span>of</span> <span className="font-semibold tabular-nums">{cap}</span> <span>used</span></p>
      <progress value={shown} max={cap} aria-label="Questions used today" className="h-3 w-full appearance-none overflow-hidden rounded-full bg-soft [&::-moz-progress-bar]:bg-teal [&::-webkit-progress-bar]:bg-soft [&::-webkit-progress-value]:bg-teal" />
      {earned?.on_now && (
        <div className="grid gap-1.5 border-t border-line pt-3">
          <h3 className="text-[17px]">Earn extra questions</h3>
          <p><span className="font-semibold tabular-nums">{earned.ready}</span> <span>extra questions ready to use. They wait until today&rsquo;s run out.</span></p>
          <ul className="grid gap-1 text-[15.5px]">
            {earned.per_rating > 0 && <li><span>Rate an answer in</span> <Link href="/chat">chat</Link>: <span className="font-semibold tabular-nums">+{earned.per_rating}</span></li>}
            {earned.per_fact > 0 && <li><span>Fill in a fact missing on</span> <Link href="/horses">your horse</Link>: <span className="font-semibold tabular-nums">+{earned.per_fact}</span></li>}
          </ul>
          <p className="text-[15px] text-muted"><span>Earned today:</span> <span className="tabular-nums">{earned.earned_today}</span> <span>of</span> <span className="tabular-nums">{earned.per_day}</span></p>
        </div>
      )}
    </Card>
  );
}
