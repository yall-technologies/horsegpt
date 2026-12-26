import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@core/ui/page-header";
import { RunClockForm } from "./run-clock-form";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import { videoRules } from "../data/rules";
import { mayShare, modelOk } from "../data/runs";

export const runClockMetadata: Metadata = { title: "Time a run from video" };

// Video AI that times the run itself: every real frame, the nose across the timer line, barrel turns.
export async function RunClockPage() {
  const [{ rows }, tz, rules, canShare, findBarrels] = await Promise.all([listHorses(), getTz(), videoRules(), mayShare(), modelOk("yolox_tiny")]);
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video">Video and photo AI</Link></p>
      <PageHeader title="Time a run from video" sub="Barrel run time from the video itself: the nose across the timer line at the start and the finish, read frame by frame." />
      <div className="max-w-[860px]">
        <RunClockForm horses={rows.map((h) => ({ id: h.id, name: callName(h) }))} today={todayIn(tz)} audience={rules.audience} canShare={canShare} findBarrels={findBarrels} />
      </div>
    </>
  );
}
