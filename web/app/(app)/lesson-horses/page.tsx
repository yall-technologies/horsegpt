import type { Metadata } from "next";
import Link from "next/link";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { LessonBoard } from "@/components/riding/lesson-board";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { addDays, dayTitle, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { listLessonHorses, listUses } from "@/lib/data/riding";
import { getTz } from "@core/config/tz";
import { weekStart } from "@/lib/workload";

export const metadata: Metadata = { title: "Lesson horses" };

// The barn's lesson horses today: who can still work, who is at or over their limit. Log each lesson in one tap.
export default async function LessonHorsesPage() {
  const tz = await getTz();
  const today = todayIn(tz);
  const [horses, lessons, uses] = await Promise.all([listHorses(), listLessonHorses(), listUses(addDays(weekStart(today), -7))]);
  const missing = lessons.state === "missing" || uses.state === "missing";
  return (
    <>
      <TzCookie current={tz} />
      <Link href="/ride/more" className="inline-flex min-h-12 items-center font-semibold">Back to riding</Link>
      <PageHeader title="Lesson horses" sub={`${dayTitle(today)}. Daily and weekly limits for each horse, and every lesson logged against them.`} />
      {missing ? <NotSwitchedOn what="Lesson horse limits" />
        : (lessons.state === "error" || horses.failed) && lessons.rows.length === 0 ? <ErrorState title="Lesson horses didn't load." body="It may be a weak signal. Reload the page to try again." />
        : <LessonBoard lessons={lessons.rows} uses={uses.rows} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} today={today} />}
    </>
  );
}
