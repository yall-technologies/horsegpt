"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import type { RunMark, RunNumbers, VideoRules } from "../../domain/run-types";
import { AskFrame } from "./ask-frame";
import { FigurePanel } from "./figure-panel";
import { MarkPanel } from "./mark-panel";
import type { PictureTools } from "./panel-kit";
import { TurnPanel } from "./turn-panel";

export type PlayerRun = {
  startMs: number | null; marks: RunMark[]; numbers: RunNumbers; turns: number; turnWord: string; points: VideoRules["points"]; canMark: boolean; canMeasure: boolean;
};
type Name = "mark" | "turn" | "figure" | "ask";
type Props = { logId: string; videoUrl: string; run: PlayerRun | null; canAskFrame: boolean; picture: PictureTools; onPause: () => void };

/** The tools under the player, one open at a time. */
export function RunPanels({ logId, videoUrl, run, canAskFrame, picture, onPause }: Props) {
  const [open, setOpen] = useState<Name | null>(null);
  const tabs: [Name, string, boolean][] = [
    ["mark", "Mark the crossings", Boolean(run?.canMark)],
    ["turn", `Measure a ${run?.turnWord.toLowerCase() ?? "turn"}`, Boolean(run?.canMeasure && run.turns > 0)],
    ["figure", "Stick figure", Boolean(run?.canMeasure)],
    ["ask", "Ask about this frame", canAskFrame],
  ];
  const shown = tabs.filter((t) => t[2]);
  if (!shown.length) return null;
  const choose = (n: Name) => { picture.stop(); onPause(); setOpen((o) => (o === n ? null : n)); };
  return (
    <div className="grid gap-3">
      <div role="group" aria-label="Tools for this run" className="flex flex-wrap gap-2">
        {shown.map(([name, label]) => <Button key={name} size="sm" variant={open === name ? "primary" : "secondary"} aria-expanded={open === name} onClick={() => choose(name)}>{label}</Button>)}
      </div>
      {open && shown.some((t) => t[0] === open) && (
        <div className="rounded-[16px] border border-line bg-card p-4">
          {open === "mark" && run && <MarkPanel logId={logId} points={run.points} marks={run.marks} turns={run.turns} turnWord={run.turnWord} startMs={run.startMs} picture={picture} />}
          {open === "turn" && run && <TurnPanel logId={logId} numbers={run.numbers} turns={run.turns} turnWord={run.turnWord} picture={picture} />}
          {open === "figure" && run && <FigurePanel logId={logId} numbers={run.numbers} turns={run.turns} turnWord={run.turnWord} picture={picture} />}
          {open === "ask" && <AskFrame logId={logId} videoUrl={videoUrl} atMs={picture.atMs} onPause={onPause} />}
        </div>
      )}
    </div>
  );
}
