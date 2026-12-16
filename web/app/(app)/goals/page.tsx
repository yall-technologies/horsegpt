import type { Metadata } from "next";
import { TzCookie } from "@/components/care/tz-cookie";
import { GoalsBoard } from "@/components/riding/goals-board";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { PublicPrograms } from "@/components/riding/public-programs";
import { listGoals, listPublicGoals, myGoalExtras } from "@/lib/data/riding";
import { getTz } from "@/lib/tz";
import { MyOtherGoals } from "@/components/riding/my-other-goals";

export const metadata: Metadata = { title: "Goals" };

// Goals, streaks and badges. Progress is worked out from the logs each time (lib/goals.ts), so it is never out of date.
export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 80);
  const tz = await getTz();
  const today = todayIn(tz);
  const [{ goals, logs, state }, horses, extras, pub] = await Promise.all([listGoals(), listHorses(), myGoalExtras(), listPublicGoals(q)]);
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Goals" sub="Set a goal, log it in one tap, and keep your streak going. Badges show up as you earn them." />
      {state === "error" && goals.length === 0 ? <ErrorState title="Your goals didn't load." body="It may be a weak signal. Reload the page to try again." />
        : <GoalsBoard goals={goals} logs={Object.fromEntries(logs)} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} today={today} extras={extras} />}
      <MyOtherGoals />
      <div className="mt-8"><PublicPrograms rows={pub.rows} state={pub.state} q={q} /></div>
    </>
  );
}
