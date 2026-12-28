"use client";
import { useState } from "react";
import { saveDayAction } from "../../actions/save-day";
import { blockStats, joinNext, moveCut, splitAt, type Block } from "../../domain/split-track";
import { distWords, minutesWords, type Pt, type Units } from "../../domain/ride-core";
import { MS_PER_MINUTE } from "@core/config/units";
import { ActionForm } from "./action-form";
import { BlockCard, type Choice, type Named } from "./block-card";
import { LineDrawing } from "./line-drawing";

export type SorterProps = {
  trackId: string; pts: Pt[]; breaks: number[]; suggested: Block[]; pauseMs: number; units: Units; tz: string;
  horses: Named[]; dayTypes: Named[]; horseId: string | null;
};

export function DaySorter({ trackId, pts, breaks, suggested, pauseMs, units, tz, horses, dayTypes, horseId }: SorterProps) {
  const [blocks, setBlocks] = useState<(Block & Choice)[]>(() => suggested.map((b) => ({ ...b, keep: !b.driving, horse: horseId ?? "", day: dayTypes[0]?.id ?? "", how: 0 })));
  const time = (ms: number, h23 = false) => new Intl.DateTimeFormat("en-US", { hour: h23 ? "2-digit" : "numeric", minute: "2-digit", timeZone: tz, ...(h23 && { hourCycle: "h23" }) }).format(ms);
  const kept = blocks.filter((b) => b.keep);
  const split = (k: number, clock: string) => {
    const b = blocks[k]!;
    const at = pts.slice(b.from, b.to + 1).find((p) => time(p[2], true) === clock) ?? pts.slice(b.from, b.to + 1).find((p) => time(p[2], true) > clock);
    if (at) setBlocks(splitAt(blocks, pts, k, at[2]));
  };
  return (
    <div className="grid gap-4">
      <LineDrawing units={units} label={`Your track cut into ${blocks.length} blocks, numbered. Dashed blocks are left out.`}
        lines={blocks.map((b, i) => ({ pts: pts.slice(b.from, b.to + 1), tag: String(i + 1), dashed: !b.keep, tone: b.keep ? (i % 2 ? "gold" : "teal") : "grey" }))} />
      <ol className="grid gap-3" aria-label="Blocks in this track">
        {blocks.map((b, k) => {
          const s = blockStats(pts, b, breaks, pauseMs);
          return (
            <BlockCard key={b.from} n={k + 1} choice={b} driving={b.driving} horses={horses} dayTypes={dayTypes} last={k === blocks.length - 1}
              summary={`${time(s.startMs)} to ${time(s.endMs)} · ${distWords(s.distanceM, units)} · ${minutesWords(s.activeMs / MS_PER_MINUTE)}`}
              change={(c) => setBlocks(blocks.map((x, i) => (i === k ? { ...x, ...c } : x)))}
              move={(minutes) => setBlocks(moveCut(blocks, pts, k, minutes * MS_PER_MINUTE))}
              join={() => setBlocks(joinNext(blocks, k))} split={(clock) => split(k, clock)} />
          );
        })}
      </ol>
      <ActionForm action={saveDayAction} submit={`Save ${kept.length} ${kept.length === 1 ? "ride" : "rides"}`} icon="check">
        <input type="hidden" name="trackId" value={trackId} />
        <input type="hidden" name="blocks" value={JSON.stringify(kept.map(({ from, to, horse, day, how }) => ({ from, to, horse, day, how })))} />
        <p className="text-muted">A ride with no horse waits on My day until you pick one.</p>
      </ActionForm>
    </div>
  );
}
