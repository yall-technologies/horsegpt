import type { BarrelResult } from "./barrel-detect";
import type { Crossing, Pt } from "@/lib/vision/run-clock";

export type Step = "pick" | "reading" | "start" | "finish" | "b1" | "b2" | "b3" | "timing" | "barrels" | "done";
export type NPt = { x: number; y: number }; // 0..1 across and down the picture
export type LineM = { frame: number; pts: NPt[] };
export type BarM = { frame: number; p: NPt } | null;
export type Result = { start: Crossing & { dir?: Pt }; finish: Crossing & { dir?: Pt }; barrels: (BarrelResult | null)[]; fps: number; skipped: number };

export const BARRELS = ["b1", "b2", "b3"] as const;
// Barrel splits: entrance and exit of each barrel = the horse's front edge crossing the barrel's upright line,
// found by a horse detector in the browser (components/video/barrel-detect.ts). Rebuilt Dec 16 after the old
// "closest to the barrel" turn time was 1-2 s off the hand-timed Castle Rock key.
export const SPLITS_ON = true;
export const STEP_TEXT: Record<"start" | "finish" | "b1" | "b2" | "b3", { title: string; how: string }> = {
  start: {
    title: "Mark the timer line at the start",
    how: "Move to the moment the horse reaches the timer line going in. Tap the timer eye (or the flag judge) at the far side, at the height of the horse's nose. Then tap a second spot on the same line nearer to you. Can't see one? Tap the spot on the far wall straight across from where the camera is, at the camera's height: the line always points there.",
  },
  finish: {
    title: "Mark the timer line at the finish",
    how: "Move to the moment the horse comes home across the line, and tap the same two spots again (the camera has moved, so the line has too).",
  },
  b1: { title: "Barrel 1 (optional)", how: "Move to the first turn and tap the middle of barrel 1. Or skip the barrels and just get the run time." },
  b2: { title: "Barrel 2 (optional)", how: "Move to the second turn and tap the middle of barrel 2." },
  b3: { title: "Barrel 3 (optional)", how: "Move to the third turn and tap the middle of barrel 3." },
};
