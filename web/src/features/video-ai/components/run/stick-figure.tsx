"use client";
import { useState } from "react";
import { Photo } from "@core/ui/photo";
import type { Figure, FigurePoint } from "../../domain/run-types";
import { spotName } from "../../domain/scorecard";
import { clock } from "../../domain/kinds";
import { WIDE } from "../../domain/units";

const HORSE: [FigurePoint, FigurePoint][] = [["nose", "poll"], ["poll", "withers"], ["withers", "hip"], ["hip", "tail"], ["withers", "elbow"], ["elbow", "front_knee"], ["front_knee", "front_hoof"], ["elbow", "stifle"], ["hip", "stifle"], ["stifle", "hock"], ["hock", "hind_hoof"]];
const RIDER: [FigurePoint, FigurePoint][] = [["rider_head", "rider_shoulder"], ["rider_shoulder", "rider_hip"], ["rider_hip", "rider_knee"], ["rider_knee", "rider_heel"]];
const HIGH = 1000;
const PAD = 40;
const DOT = 7;

function Drawing({ figure, aspect, label }: { figure: Figure; aspect: number; label: string }) {
  const width = HIGH * aspect;
  const at = (p: FigurePoint) => { const v = figure.points[p]; return v ? { x: v.x * width, y: v.y * HIGH } : null; };
  const all = Object.values(figure.points).map((v) => ({ x: v.x * width, y: v.y * HIGH }));
  if (!all.length) return null;
  const x = Math.min(...all.map((p) => p.x)) - PAD, y = Math.min(...all.map((p) => p.y)) - PAD;
  const w = Math.max(...all.map((p) => p.x)) + PAD - x, h = Math.max(...all.map((p) => p.y)) + PAD - y;
  const bones = (list: [FigurePoint, FigurePoint][], tone: string) => list.map(([a, b]) => {
    const p = at(a), q = at(b);
    return p && q ? <line key={a + b} x1={p.x} y1={p.y} x2={q.x} y2={q.y} className={tone} strokeWidth={3} strokeLinecap="round" vectorEffect="non-scaling-stroke" /> : null;
  });
  return (
    <svg viewBox={`${x} ${y} ${w} ${h}`} className="h-56 w-full" role="img" aria-label={label}>
      {bones(HORSE, "stroke-ink")}
      {bones(RIDER, "stroke-teal")}
      {all.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={DOT} className="fill-muted" />)}
    </svg>
  );
}

/** Horse in dark lines, rider in green, from the points a person placed. The poster gives the picture's shape. */
export function StickFigures({ figures, turnWord, posterUrl }: { figures: Figure[]; turnWord: string; posterUrl: string | null }) {
  const [aspect, setAspect] = useState(WIDE);
  if (!figures.length) return null;
  return (
    <div className="grid gap-2">
      <h3 className="text-[17px]">Stick figures</h3>
      <Photo src={posterUrl} alt="" className="hidden" loading="eager" onLoad={(e) => { const i = e.currentTarget; if (i.naturalHeight) setAspect(i.naturalWidth / i.naturalHeight); }} />
      <ul className="grid gap-3 sm:grid-cols-2">
        {figures.map((f) => {
          const label = `${spotName(f.spot, turnWord)}, ${clock(f.at_ms)} in the video`;
          return (
            <li key={f.spot + f.at_ms} className="rounded-[14px] border border-line bg-card p-3">
              <Drawing figure={f} aspect={aspect} label={`Stick figure of horse and rider: ${label}`} />
              <p className="text-[14px] text-muted">{label}. Horse in black, rider in green.</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
