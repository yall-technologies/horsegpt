import type { BlurSpot, Shape } from "../../domain/reel";

/** One run going into a clip. */
export type ReelRun = {
  logId: string; url: string; horseName: string | null; runOn: string; arena: string | null; pattern: string;
  startMs: number | null; finishMs: number | null; videoMs: number | null; officialMs: number | null;
};
export type ReelLook = { shape: Shape; time: boolean; name: boolean; date: boolean; arena: boolean };
/** What the member changed for one run. blurSize is the patch's radius as a share of the clip's width. */
export type RunEdit = { position: number; spots: BlurSpot[]; blurSize: number };
export const NEW_EDIT: RunEdit = { position: 0.5, spots: [], blurSize: 0.08 };
