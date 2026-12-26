import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate } from "@/lib/care-dates";
import { legRows, sizeOf } from "../../domain/scorecard";
import { AUDIENCE_WORDS, type RunDetail } from "../../domain/run-types";
import { RunPlayer } from "../player/run-player";
import { AiNotes } from "./ai-notes";
import { BigTime } from "./big-time";
import { RunFiles } from "./files";
import type { RunData } from "./load-run";
import { RunDetails } from "./run-details";
import { Scorecard } from "./scorecard";
import { Section, SectionLinks } from "./section";
import { Sharing } from "./sharing";

/** One filmed run: its times, the video, and everything about it. */
export function RunView({ run, data }: { run: RunDetail; data: RunData }) {
  const { rules, switches, comments, urls, best } = data;
  const pattern = data.patterns.find((p) => p.key === run.pattern) ?? null;
  const size = sizeOf(pattern, run.size);
  const turnWord = pattern?.turn_word ?? "Turn";
  const rows = legRows(run.splits_ms, pattern, run.size, best?.splits_ms ?? null);
  const marks = switches.points17 ? run.marks : run.marks.filter((m) => m.part === "nose");
  const helper = run.mine || run.coach;
  const videoUrl = run.video_path ? urls[run.video_path] ?? null : null;
  const who = AUDIENCE_WORDS[run.audience];
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video">Video and photo AI</Link></p>
      <PageHeader title={run.horse_name ?? "Timed run"}
        sub={[longDate(run.run_on), run.arena, run.event_name, pattern?.name ?? run.pattern, run.mine ? null : `ridden by ${run.owner_name}`].filter(Boolean).join(" · ")}>
        {(run.tags.length > 0 || run.is_best) && (
          <div className="mt-2 flex flex-wrap gap-2">
            {run.is_best && <Badge tone="teal">Fastest run of this horse</Badge>}
            {run.tags.map((t) => <Badge key={t}>{t}</Badge>)}
          </div>
        )}
      </PageHeader>
      {run.hidden && run.mine && (
        <p role="alert" className="mb-4 rounded-[12px] border border-error-line bg-error-soft px-3 py-2">Staff took this run down. Other people can’t see it.</p>
      )}
      <BigTime run={run} />
      {comments.failed && <div className="mb-4"><ErrorState title="Comments didn't load." body="Reload the page to try again." /></div>}
      <RunPlayer key={run.log_id} logId={run.log_id} videoUrl={videoUrl} comments={comments.rows} voiceUrls={urls} canDelete={run.mine} canComment={run.can_comment} speeds={rules.speeds}
        voiceSeconds={switches.voice ? rules.voiceSeconds : null} canAskFrame={switches.askFrame && helper && data.shareOk}
        audienceNote={`${run.mine ? "Who sees this run and its comments" : "The rider chose who sees this run and its comments"}: ${who.name}.`}
        run={{
          startMs: run.start_ms, marks, numbers: run.numbers, turns: size?.turns.length ?? 0, turnWord,
          points: switches.points17 ? rules.points : rules.points.filter((p) => p.part === "nose"), canMark: helper, canMeasure: run.mine,
        }} />
      <SectionLinks />
      <Section id="scorecard" title={switches.scorecard ? "Scorecard" : "Splits"}>
        <Scorecard run={run} rows={rows} marks={marks} size={size} turnWord={turnWord} full={switches.scorecard} posterUrl={run.poster_path ? urls[run.poster_path] ?? null : null} />
        {switches.aiNotes && helper && <AiNotes logId={run.log_id} notes={data.notes.rows} failed={data.notes.failed} />}
      </Section>
      <Section id="files" title="Files">
        <RunFiles logId={run.log_id} marks={marks} startMs={run.start_ms} turnWord={turnWord} printable={switches.scorecard}
          videoHref={run.mine && videoUrl ? `${videoUrl}&download=run-${run.run_on}.${run.video_path?.split(".").pop() ?? "mp4"}` : null} />
      </Section>
      <Section id="details" title="Details"><RunDetails run={run} data={data} patternName={pattern?.name ?? run.pattern} size={size} /></Section>
      <Section id="sharing" title="Sharing"><Sharing run={run} data={data} /></Section>
    </>
  );
}
