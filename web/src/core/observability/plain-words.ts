import type { CiState, RunnerJob } from "./commandCenterSnapshot.ts";

/** What Vercel's build and a job came to, in the words both admin screens use. */
export const BUILD_WORDS: Record<CiState, string> = { passing: "Built", pending: "Building now", failing: "Build failed", unknown: "Not known" };
export const JOB_WORDS: Record<CiState, string> = { passing: "worked", pending: "running now", failing: "failed", unknown: "result not known" };

/** How the last nightly backup went. One that isn't known never reads as fine. */
export function backupWords(last: RunnerJob | null, when: (iso: string) => string): string {
  return last ? `Last backup ${JOB_WORDS[last.result]}, ${when(last.atIso)}` : "Last backup not known";
}

const CLOCK: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };

/** How old GitHub's numbers are. The page asks every 15 seconds; GitHub is asked far less often. */
export function githubTime(readAtIso: string | null): string {
  return readAtIso ? `GitHub's numbers are from ${new Date(readAtIso).toLocaleTimeString("en-US", CLOCK)}.` : "No fresh answer from GitHub yet.";
}

/** The checks of the changes that were looked at, never said of the ones that weren't. */
export function waitingWords(count: number, looked: CiState[]): string {
  if (count === 0) return "None waiting";
  const worst = (["failing", "pending", "unknown", "passing"] as const).find((s) => looked.includes(s)) ?? "unknown";
  const words = { failing: "checks failed", pending: "checks running", unknown: "checks not known", passing: "checks passed" }[worst];
  return `${count} waiting, ${looked.length < count ? `newest ${looked.length}: ` : ""}${words}`;
}
