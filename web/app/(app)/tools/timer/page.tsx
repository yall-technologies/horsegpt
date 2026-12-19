import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/tools/back-link";
import { RunTimer } from "@/components/tools/run-timer";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "Run timer" };

export default async function TimerPage() {
  const [{ rows }, tz] = await Promise.all([listHorses(), getTz()]);
  return (
    <>
      <BackLink />
      <PageHeader title="Run timer" sub={<>Big stopwatch with splits for barrels, poles and more. Saved runs go to your <Link href="/tools/runs">run log</Link>. Have a video of the run? <Link href="/video/run-clock">Time it from the video</Link>.</>} />
      <div className="max-w-3xl">
        <RunTimer horses={rows.map((h) => ({ id: h.id, name: callName(h) }))} today={todayIn(tz)} />
      </div>
    </>
  );
}
