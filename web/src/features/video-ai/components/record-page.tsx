import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { videoRules, videoSwitches } from "../data/rules";
import { listPatterns, mayShare, modelOk } from "../data/runs";
import { RecordStudio } from "./capture/record-studio";
import { WaitingRuns } from "./upload/waiting-runs";

export const recordMetadata: Metadata = { title: "Film a run" };

export async function RecordPage() {
  if (!(await videoSwitches()).record) notFound();
  const [{ rows }, tz, rules, canShare, findBarrels, patterns, { userId }] = await Promise.all([
    listHorses(), getTz(), videoRules(), mayShare(), modelOk("yolox_tiny"), listPatterns(), db(),
  ]);
  if (!userId) notFound();
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video">Video and photo AI</Link></p>
      <PageHeader title="Film a run" sub="Film it here or add a video from this phone, then time it." />
      <div className="grid max-w-[860px] gap-5">
        <WaitingRuns userId={userId} />
        <RecordStudio userId={userId} horses={rows.map((h) => ({ id: h.id, name: callName(h) }))} today={todayIn(tz)} rules={rules} canShare={canShare} findBarrels={findBarrels} patterns={patterns} />
      </div>
    </>
  );
}
