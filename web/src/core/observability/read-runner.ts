import "server-only";
import { askGitHub } from "./ask-github";
import { macJobs, runnerNote, type WorkflowJob } from "./runner-jobs";
import type { RunnerJob } from "./commandCenterSnapshot";

const MAC_WORKFLOWS = ["db-backup-drive.yml", "data-pulls-own.yml"] as const; // the only jobs that still need it

/** What the Mac Studio last did for us, from GitHub's record of its jobs. */
export async function readRunner(): Promise<{ jobs: RunnerJob[]; known: boolean; note: string | null }> {
  const lists = await Promise.all(MAC_WORKFLOWS.map(async (file) => {
    const runs = await askGitHub<{ workflow_runs?: { id: number }[] }>(`/actions/workflows/${file}/runs?per_page=1`);
    const id = runs?.workflow_runs?.[0]?.id;
    return id ? askGitHub<{ jobs?: WorkflowJob[] }>(`/actions/runs/${id}/jobs`) : null;
  }));
  const loaded = lists.filter((l) => l !== null);
  return { jobs: macJobs(loaded.flatMap((l) => l.jobs ?? [])), known: loaded.length === lists.length, note: runnerNote(loaded.length, lists.length) };
}
