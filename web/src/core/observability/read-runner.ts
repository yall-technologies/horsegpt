import "server-only";
import { askGitHub } from "./ask-github";
import { backupJob, macJobs, runnerNote, type WorkflowJob } from "./runner-jobs";
import type { RunnerJob } from "./commandCenterSnapshot";

const MAC_WORKFLOWS = ["db-backup-drive.yml", "data-pulls-own.yml"] as const; // the only jobs that still need it
const BACKUP_WORKFLOW = "db-backup.yml";

/** The jobs of a workflow's newest run. Null when GitHub didn't answer or it never ran. */
async function newestJobs(file: string): Promise<WorkflowJob[] | null> {
  const runs = await askGitHub<{ workflow_runs?: { id: number }[] }>(`/actions/workflows/${file}/runs?per_page=1`);
  const id = runs?.workflow_runs?.[0]?.id;
  const list = id ? await askGitHub<{ jobs?: WorkflowJob[] }>(`/actions/runs/${id}/jobs`) : null;
  return list ? list.jobs ?? [] : null;
}

/** What the Mac Studio last did for us, from GitHub's record of its jobs. */
export async function readRunner(): Promise<{ jobs: RunnerJob[]; known: boolean; note: string | null }> {
  const lists = await Promise.all(MAC_WORKFLOWS.map(newestJobs));
  const loaded = lists.filter((l) => l !== null);
  return { jobs: macJobs(loaded.flat()), known: loaded.length === lists.length, note: runnerNote(loaded.length, lists.length) };
}

/** How the last nightly backup went. Null when it isn't known. */
export async function readBackup(): Promise<RunnerJob | null> {
  return backupJob(await newestJobs(BACKUP_WORKFLOW) ?? []);
}
