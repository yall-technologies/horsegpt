"use client";
import { Button, ButtonLink, buttonClass } from "@core/ui/button";
import { crossingsCsv } from "../../domain/scorecard";
import type { RunMark } from "../../domain/run-types";

type Props = { logId: string; marks: RunMark[]; startMs: number | null; turnWord: string; printable: boolean; videoHref: string | null };

/** What a member can take away from a run. */
export function RunFiles({ logId, marks, startMs, turnWord, printable, videoHref }: Props) {
  function download() {
    const url = URL.createObjectURL(new Blob([crossingsCsv({ marks, start_ms: startMs }, turnWord)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = "crossings.csv"; a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {marks.length > 0 && <Button icon="file" onClick={download}>Download crossings.csv</Button>}
        {printable && <ButtonLink href={`/video/${logId}/scorecard`} icon="doc">Print or save as PDF</ButtonLink>}
        {videoHref && <a href={videoHref} className={buttonClass("secondary")}>Download video</a>}
      </div>
      {!marks.length && <p className="text-muted">No crossings are marked, so there is no crossings file yet.</p>}
    </div>
  );
}
