import { Badge } from "@core/ui/badge";
import { formatMs } from "@/lib/tools/runs";
import type { RunDetail } from "../../domain/run-types";

/** The times of a run: the official one first when there is one. */
export function BigTime({ run }: { run: Pick<RunDetail, "official_ms" | "official_note" | "video_ms" | "plus_minus_ms"> }) {
  const video = run.video_ms === null ? null : (
    <>{formatMs(run.video_ms)}{run.plus_minus_ms ? <span className="text-[17px] font-semibold text-muted"> ± {formatMs(run.plus_minus_ms)}</span> : null}</>
  );
  return (
    <div className="mb-5 grid gap-2">
      {run.official_ms !== null && (
        <div>
          <Badge tone="gold">Official time</Badge>
          <p className="text-[44px] font-bold leading-tight tabular-nums">{formatMs(run.official_ms)}</p>
          {run.official_note && <p className="text-[14px] text-muted">{run.official_note}</p>}
        </div>
      )}
      {video && (
        <div>
          <p className="font-semibold">The time from the video</p>
          <p className={`${run.official_ms === null ? "text-[44px]" : "text-[26px]"} font-bold leading-tight tabular-nums`}>{video}</p>
          {run.plus_minus_ms ? <p className="text-[14px] text-muted">± means the time from the video could be off by about that much, either way.</p> : null}
        </div>
      )}
      {run.official_ms === null && run.video_ms === null && <p className="font-semibold">No time on this run yet.</p>}
    </div>
  );
}
