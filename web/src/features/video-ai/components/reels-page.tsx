import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { getRun, listRuns, mayShare, recap } from "../data/runs";
import { videoRules, videoSwitches } from "../data/rules";
import { signedUrls } from "../data/signed-urls";
import { seasonOf } from "../domain/rules-text";
import type { RunCard } from "../domain/run-types";
import { runLabel } from "./compare/label";
import { ReelEditor } from "./reels/editor";
import { RunPicker } from "./reels/run-picker";
import type { ReelRun } from "./reels/types";
import { SwitchedOff } from "./switched-off";

export const reelsMetadata: Metadata = { title: "Make a clip of your runs" };

/** The best run of each horse and pattern this season, to start the choice with. */
async function seasonBest(ends: string): Promise<string[]> {
  const season = seasonOf(todayIn(await getTz()), ends);
  const { rows } = await recap(season.from, season.to);
  return rows.flatMap((r) => (r.best_log ? [r.best_log] : []));
}

// A short tall or square video made on the phone from the member's own runs.
export async function ReelsPage({ searchParams }: { searchParams: Promise<{ run?: string | string[] }> }) {
  const on = await videoSwitches();
  if (!on.reels) return <SwitchedOff title="Make a clip of your runs" what="Reels are" />;
  const [q, rules, mine, canShare] = await Promise.all([searchParams, videoRules(), listRuns("mine"), mayShare()]);
  const asked = [...new Set([q.run ?? []].flat())].slice(0, rules.reelRunsMax);
  const found = (await Promise.all(asked.map((id) => getRun(id)))).flatMap((r) => (r?.mine && r.video_path ? [{ ...r, video_path: r.video_path }] : []));
  const urls = await signedUrls(found.map((r) => r.video_path));
  const chosen: ReelRun[] = found.flatMap((r) => {
    const url = urls[r.video_path];
    return url ? [{
      logId: r.log_id, url, horseName: r.horse_name, runOn: r.run_on, arena: r.arena, pattern: r.pattern,
      startMs: r.start_ms, finishMs: r.finish_ms, videoMs: r.video_ms, officialMs: r.official_ms,
    }] : [];
  });
  const withVideo = mine.rows.filter((r: RunCard) => r.video_path);
  const preselect = asked.length ? chosen.map((r) => r.logId)
    : (await seasonBest(rules.seasonEnds)).filter((id) => withVideo.some((r) => r.log_id === id)).slice(0, rules.reelRunsMax);
  const picker = <RunPicker key={preselect.join()} runs={withVideo.map((r) => ({ id: r.log_id, label: runLabel(r) }))} chosen={preselect} max={rules.reelRunsMax} />;
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video">Video and photo AI</Link></p>
      <PageHeader title="Make a clip of your runs" sub="The clip is made on this phone or computer. It stays here until you share it." />
      <div className="grid max-w-[1000px] gap-6">
        {asked.length > chosen.length && <ErrorState title="Some runs couldn't be opened." body="You can only make a clip from your own runs that have a video. Check your signal and try again." />}
        {chosen.length > 0 ? (
          <>
            <ReelEditor key={preselect.join()} runs={chosen} songs={rules.music} canShare={canShare} />
            <details className="rounded-[12px] border border-line bg-side px-4">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">Change the runs in this clip</summary>
              <div className="pb-4">{picker}</div>
            </details>
          </>
        ) : mine.failed ? (
          <ErrorState title="Your runs didn't load." body="Check your signal and reload the page." />
        ) : withVideo.length === 0 ? (
          <EmptyState icon="video" title="No runs with video yet" body="Time a run from its video and save it, then make a clip of it here." action={{ label: "Time a run from video", href: "/video/run-clock" }} />
        ) : picker}
      </div>
    </>
  );
}
