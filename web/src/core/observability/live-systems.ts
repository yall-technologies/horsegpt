import "server-only";
import { unstable_cache } from "next/cache";
import { REPO, githubToken } from "./ask-github";
import { CHANGES_NOT_KNOWN, defaultRepoSnapshot, type CommandCenterRepoSnapshot, type DatabaseChanges, type RunnerJob } from "./commandCenterSnapshot";
import { readChanges } from "./read-changes";
import { readChecks } from "./read-checks";
import { readRepo } from "./read-repo";
import { readBackup, readRunner } from "./read-runner";
import { KEEP_WITH_KEY_S, KEEP_WITHOUT_KEY_S, turnAt } from "./reading-age";

const WAIT_AFTER_NO_ANSWER_MS = 300_000;
const SHORT_SHA = 7;
const NO_ANSWER = "No fresh answer from GitHub yet. It asks again by itself.";
const NO_JOBS = "No fresh answer from GitHub yet, so its last jobs aren't known.";
const KEEP_S = githubToken() ? KEEP_WITH_KEY_S : KEEP_WITHOUT_KEY_S;

export type LiveSystems = {
  repo: CommandCenterRepoSnapshot;
  runner: { jobs: RunnerJob[]; known: boolean; note: string | null };
  backup: RunnerJob | null;
  changes: DatabaseChanges;
  checks: { proven: number; total: number } | null;
};

let noAnswerAtMs = 0;
let asked: { turn: number; reading: ReturnType<typeof keptReading> } | null = null;

// A failed reading throws, so it is never kept. The next try waits, or every open page would ask again every 15 seconds.
const keptReading = unstable_cache(async (_turn: number) => {
  if (Date.now() - noAnswerAtMs < WAIT_AFTER_NO_ANSWER_MS) throw new Error("waiting to ask GitHub again");
  const readAtIso = new Date().toISOString();
  const repo = await readRepo();
  if (!repo) {
    noAnswerAtMs = Date.now();
    throw new Error("GitHub didn't answer");
  }
  const [runner, backup, changes, checks] = await Promise.all([readRunner(), readBackup(), readChanges(), readChecks()]);
  return { repo: { ...repo, readAtIso }, runner, backup, changes, checks };
}, ["live-systems-2", REPO], { revalidate: KEEP_S });

/** One reading for each stretch of time, however many pages ask at once. */
function readingNow() {
  const turn = turnAt(KEEP_S);
  if (asked?.turn !== turn) {
    const reading = keptReading(turn);
    asked = { turn, reading };
    reading.catch(() => { asked = null; });
  }
  return asked.reading;
}

/** GitHub, Vercel's build, the Mac Studio, the last backup and the launch checks in one reading, which Live Numbers and Admin Home share. */
export async function readLiveSystems(): Promise<LiveSystems> {
  const fresh = await readingNow().catch(() => null);
  const siteCommitSha = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, SHORT_SHA) || null;
  if (!fresh) return { repo: { ...defaultRepoSnapshot(NO_ANSWER), siteCommitSha }, runner: { jobs: [], known: false, note: NO_JOBS }, backup: null, changes: CHANGES_NOT_KNOWN, checks: null };
  return { ...fresh, repo: { ...fresh.repo, siteCommitSha } };
}
