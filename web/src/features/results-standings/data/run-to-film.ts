import "server-only";
import { readLiveFlag } from "@core/policy/live-flag";
import { placeLabel } from "@/lib/data/results-read";
import { readRunName, runKey } from "../domain/run-key";
import { oneRun } from "./one-run";

export type RunToFilm = { token: string; key: string; label: string };

/** The run somebody wants to add a video to, checked against the results we hold. Null when it's gone or videos are switched off. */
export async function runToFilm(token: string | null | undefined): Promise<RunToFilm | null> {
  const name = token ? readRunName(token) : null;
  if (!token || !name || !(await readLiveFlag("results_videos"))) return null;
  const got = await oneRun(name);
  if (got.state !== "ok") return null;
  const l = got.line;
  return { token, key: runKey(name), label: [placeLabel(l.place), l.rider, l.horse, got.show?.name, l.class_name].filter(Boolean).join(" · ") };
}
