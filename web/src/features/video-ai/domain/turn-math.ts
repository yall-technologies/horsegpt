import { degreesAt } from "./drawing.ts";
import type { Figure, FigurePoint, NPoint, TurnNumbers } from "./run-types.ts";

const TENTHS = 10;
// Estimates from taps on a paused picture. Points are shares of the picture; aspect is its width over its height.

export const BARREL_INCHES = 34.5;
const INCHES_PER_FOOT = 12;
const HALF_TURN = 180;
export const MAX_FIGURES = 6;
/** A barrel shorter than this share of the picture is too small to measure against. */
const SMALLEST_BARREL = 0.01;

const far = (a: NPoint, b: NPoint, aspect: number) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);
const pair = (p: NPoint): [number, number] => [p.x, p.y];

/** How far the horse's middle is from the bottom of the barrel, in feet to one decimal. */
export function pocketFeet(top: NPoint, bottom: NPoint, horse: NPoint, aspect: number): number | null {
  const barrel = far(top, bottom, aspect);
  if (barrel < SMALLEST_BARREL) return null;
  return Math.round((far(bottom, horse, aspect) / barrel) * (BARREL_INCHES / INCHES_PER_FOOT) * TENTHS) / TENTHS;
}

/** The angle at the middle tap, in whole degrees. */
export function angleOf(a: NPoint, corner: NPoint, b: NPoint, aspect: number): number | null {
  return degreesAt([pair(a), pair(corner), pair(b)], aspect);
}

/** Degrees between the way the horse is going (from a spot behind it) and the line to the barrel. */
export function entryDegrees(behind: NPoint, horse: NPoint, barrel: NPoint, aspect: number): number | null {
  const d = angleOf(behind, horse, barrel, aspect);
  return d === null ? null : HALF_TURN - d;
}

/** Puts new numbers on one turn and keeps the ones already there. */
export function mergeTurn(turns: TurnNumbers[] | undefined, next: TurnNumbers): TurnNumbers[] {
  const old = turns?.find((t) => t.turn === next.turn);
  return [...(turns ?? []).filter((t) => t.turn !== next.turn), { ...old, ...next }].sort((a, b) => a.turn - b.turn);
}

/** Adds a figure or replaces the one at the same spot. Null when the run already holds the most it can. */
export function mergeFigure(figures: Figure[] | undefined, next: Figure): Figure[] | null {
  const rest = (figures ?? []).filter((f) => f.spot !== next.spot);
  return rest.length >= MAX_FIGURES ? null : [...rest, next];
}

export const FIGURE_NAMES: Record<FigurePoint, string> = {
  nose: "Horse's nose", poll: "Poll", withers: "Withers", hip: "Point of the hip", tail: "Top of the tail", elbow: "Elbow", front_knee: "Front knee",
  front_hoof: "Front hoof", stifle: "Stifle", hock: "Hock", hind_hoof: "Hind hoof", rider_head: "Rider's head", rider_shoulder: "Rider's shoulder",
  rider_hip: "Rider's hip", rider_knee: "Rider's knee", rider_heel: "Rider's heel",
};
export const FIGURE_BONES: [FigurePoint, FigurePoint][] = [
  ["nose", "poll"], ["poll", "withers"], ["withers", "hip"], ["hip", "tail"], ["withers", "elbow"], ["elbow", "front_knee"], ["front_knee", "front_hoof"],
  ["hip", "stifle"], ["stifle", "hock"], ["hock", "hind_hoof"], ["rider_head", "rider_shoulder"], ["rider_shoulder", "rider_hip"], ["rider_hip", "rider_knee"], ["rider_knee", "rider_heel"],
];
