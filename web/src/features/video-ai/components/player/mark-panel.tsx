"use client";
import { useState } from "react";
import { createPortal } from "react-dom";
import { formatMs } from "@/lib/tools/runs";
import { Button } from "@core/ui/button";
import { setMarkAction } from "../../actions/set-mark";
import { clock } from "../../domain/kinds";
import type { MarkPart, NPoint, RunMark, VideoRules } from "../../domain/run-types";
import { spotName } from "../../domain/scorecard";
import { Marks, SAME_PICTURE_MS, SaveNote, useSave, type PictureTools } from "./panel-kit";

const PART_NAMES: Record<MarkPart, string> = { nose: "Nose", leg: "Rider's leg", hip: "Hip" };
type Props = { logId: string; points: VideoRules["points"]; marks: RunMark[]; turns: number; turnWord: string; startMs: number | null; picture: PictureTools };

/** Sets, moves or takes off each crossing of the run by hand. */
export function MarkPanel({ logId, points, marks, turns, turnWord, startMs, picture }: Props) {
  const choices = points.flatMap((g) => g.spots.filter((s) => Number(/^b(\d)/.exec(s)?.[1] ?? 0) <= turns).map((spot) => ({ part: g.part, spot, key: `${g.part}:${spot}` })));
  const [key, setKey] = useState(choices[0]?.key ?? "");
  const [tapped, setTapped] = useState<{ p: NPoint; atMs: number } | null>(null);
  const saving = useSave();
  const chosen = choices.find((c) => c.key === key);
  const markOf = (c: { part: MarkPart; spot: string }) => marks.find((m) => m.part === c.part && m.spot === c.spot);
  const mark = chosen && markOf(chosen);
  const when = (ms: number) => (startMs === null || ms < startMs ? `${clock(ms)} in the video` : `${formatMs(ms - startMs)} into the run`);
  const spot = tapped && Math.abs(tapped.atMs - picture.atMs) < SAME_PICTURE_MS ? tapped.p : null;

  if (!choices.length) return <p className="text-[15px]">There are no crossings to mark for this pattern.</p>;

  async function set(atMs: number | null) {
    if (!chosen) return;
    const ok = await saving.save(() => setMarkAction(logId, { part: chosen.part, spot: chosen.spot, atMs, at: atMs === null ? undefined : spot ?? undefined }),
      atMs === null ? "Taken off." : "Set.");
    if (ok) { setTapped(null); picture.stop(); }
  }

  return (
    <div className="grid gap-3">
      <p className="text-[15px]">Pick a crossing, step to the exact frame, then press Set here.</p>
      <ul className="grid max-h-72 gap-1 overflow-y-auto">
        {choices.map((c) => {
          const m = markOf(c);
          return (
            <li key={c.key}>
              <button type="button" aria-pressed={c.key === key} onClick={() => { setKey(c.key); setTapped(null); }}
                className={`grid min-h-11 w-full gap-0.5 rounded-[12px] border px-3 py-1.5 text-left ${c.key === key ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
                <span className="font-semibold">{spotName(c.spot, turnWord)} · {PART_NAMES[c.part]}</span>
                <span className="text-[14px] text-muted">{m ? `Set at ${when(m.at_ms)}, found by ${m.how === "hand" ? "a person" : "the app"}` : "Not set"}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-2">
        {mark && <Button size="sm" onClick={() => picture.seek(mark.at_ms)}>Go to it</Button>}
        <Button size="sm" variant="primary" disabled={saving.busy || !chosen} onClick={() => void set(picture.atMs)}>Set here</Button>
        <Button size="sm" aria-pressed={picture.picking} onClick={() => (picture.picking ? picture.stop() : picture.pick((p, atMs) => setTapped({ p, atMs })))}>
          {picture.picking ? "Stop tapping" : "Tap the spot too (optional)"}
        </Button>
        {mark && <Button size="sm" variant="ghost" disabled={saving.busy} onClick={() => void set(null)}>Take off</Button>}
      </div>
      {picture.picking && <p aria-live="polite" className="text-[14px] text-muted">{spot ? "Spot picked. Press Set here." : "Tap the place on the picture where it crosses."}</p>}
      <SaveNote busy={saving.busy} error={saving.error} done={saving.done} />
      {picture.layer && spot && createPortal(<Marks aspect={picture.aspect} points={[spot]} />, picture.layer)}
    </div>
  );
}
