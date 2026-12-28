import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getRun } from "../data/runs";
import { getVideoLog } from "../data/video-logs";
import { LegacyRide } from "./run/legacy-ride";
import { loadRun } from "./run/load-run";
import { RunView } from "./run/run-view";

export const runMetadata: Metadata = { title: "Run video" };

// A timed run has its own page with times, scorecard and sharing. A plain ride video keeps the coaching screen.
export async function RunPage({ params }: { params: Promise<{ logId: string }> }) {
  const { logId } = await params;
  const run = await getRun(logId);
  if (run) return <RunView run={run} data={await loadRun(run)} />;
  const log = await getVideoLog(logId);
  if (!log || !log.videoPath) notFound();
  return <LegacyRide log={log} videoPath={log.videoPath} />;
}
