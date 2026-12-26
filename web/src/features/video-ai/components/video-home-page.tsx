import type { Metadata } from "next";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { listReviews } from "../data/reviews";
import { videoRules, videoSwitches } from "../data/rules";
import { listRuns } from "../data/runs";
import { listVideoLogs } from "../data/video-logs";
import { HomeFirst } from "./home-first";
import { HomeLinks } from "./home-links";
import { HomeLooks } from "./home-looks";
import { HomeRides } from "./home-rides";
import { HomeRuns } from "./home-runs";
import { VideoStart } from "./video-start";

export const videoHomeMetadata: Metadata = { title: "Video and photo AI" };

const REVIEWS_SHOWN = 60;
const RIDES_SHOWN = 12;
// Filmed runs are taken out of the ride list, so more are read than shown.
const RIDES_READ = 60;
const RUNS_READ = 200;

/** The video app's front door: film or time a run, what you filmed, then looks, coaching rides and past looks. */
export async function VideoHomePage() {
  const [mine, reviews, logs, tz, rules, switches] = await Promise.all([
    listRuns("mine", {}, RUNS_READ), listReviews({ limit: REVIEWS_SHOWN }), listVideoLogs(RIDES_READ), getTz(), videoRules(), videoSwitches(),
  ]);
  const filmed = new Set(mine.rows.map((r) => r.log_id));
  return (
    <>
      <PageHeader title="Video and photo AI" sub="Film your runs, time them from the video, and keep every one." />
      <div className="mb-4 flex flex-wrap gap-2">
        <ButtonLink href={switches.record ? "/video/record" : "/video/run-clock"} variant="primary" icon="video">{switches.record ? "Film or add a run" : "Add a run"}</ButtonLink>
        <ButtonLink href="/video/run-clock" icon="clock">Time a run from video</ButtonLink>
      </div>
      <HomeLinks switches={switches} />
      {mine.failed ? <div className="mb-8"><ErrorState title="Your runs didn't load" body="It may be a weak signal. Reload the page to try again." /></div>
        : mine.rows.length === 0 && <HomeFirst />}
      <HomeRuns last={mine.rows[0]} switches={switches} rules={rules} today={todayIn(tz)} />
      <VideoStart />
      <HomeRides logs={logs.rows.filter((l) => !filmed.has(l.id)).slice(0, RIDES_SHOWN)} />
      <HomeLooks reviews={reviews} tz={tz} />
    </>
  );
}
