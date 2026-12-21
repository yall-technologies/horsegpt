import type { Metadata } from "next";
import { PageHeader, ReportBlock } from "@core/ui";
import { formatRun, splitDelta } from "../domain/practice-clock";

export const runClockMetadata: Metadata = { title: "RunClock" };

const PRACTICE_MS = 15420;
const SPLIT_MS = 8120;

export function RunClockPage() {
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="RunClock" sub="Practice timer and first-barrel split." />
      <p className="text-[28px] font-semibold">{formatRun(PRACTICE_MS)}</p>
      <p className="text-[15px] text-muted">Split {formatRun(SPLIT_MS)} · remainder {formatRun(splitDelta(PRACTICE_MS, SPLIT_MS))}</p>
      <ReportBlock targetHref="/clock" />
    </div>
  );
}
