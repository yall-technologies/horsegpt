import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@core/ui/page-header";
import { RunClockForm } from "./run-clock-form";
import { WaitingRuns } from "./upload/waiting-runs";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { videoRules, videoSwitches } from "../data/rules";
import { listPatterns, mayShare, modelOk } from "../data/runs";

export const runClockMetadata: Metadata = { title: "Time a run from video" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Video AI that times the run itself: every real frame, the nose across the timer line, barrel turns.
export async function RunClockPage({ searchParams }: { searchParams: Promise<{ angle_of?: string }> }) {
  const { angle_of } = await searchParams;
  const [{ rows }, tz, rules, canShare, findBarrels, patterns, switches, { userId }] = await Promise.all([
    listHorses(), getTz(), videoRules(), mayShare(), modelOk("yolox_tiny"), listPatterns(), videoSwitches(), db(),
  ]);
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video">Video and photo AI</Link></p>
      <PageHeader title="Time a run from video" sub="Run time from the video itself: the nose across the timer line at the start and the finish, read frame by frame." />
      <div className="grid max-w-[860px] gap-5">
        {switches.record && <p><Link href="/video/record" className="inline-flex min-h-11 items-center">Film a run now</Link></p>}
        {userId && <WaitingRuns userId={userId} />}
        <RunClockForm userId={userId ?? ""} horses={rows.map((h) => ({ id: h.id, name: callName(h) }))} today={todayIn(tz)} rules={rules} canShare={canShare}
          findBarrels={findBarrels} patterns={patterns} angleOf={angle_of && UUID.test(angle_of) ? angle_of : null} />
      </div>
    </>
  );
}
