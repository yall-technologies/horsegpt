import "server-only";
import { askGitHub } from "./ask-github";
import { normalizeCiStatus, type DatabaseChanges } from "./commandCenterSnapshot";
import { countedChanges, type ListedFile } from "./database-changes";

const BRANCH = "main";
const FOLDER = "web/supabase/migrations";
const COMPARISON = "three-way-match.yml"; // compares the live database's list with the files, after every merge and every day

type Runs = { workflow_runs?: { status?: string; conclusion?: string | null; updated_at?: string }[] };

/** The database changes in the code, and how GitHub's last comparison of them with the live database went. */
export async function readChanges(): Promise<DatabaseChanges> {
  const [files, runs] = await Promise.all([
    askGitHub<ListedFile[]>(`/contents/${FOLDER}?ref=${BRANCH}`),
    askGitHub<Runs>(`/actions/workflows/${COMPARISON}/runs?branch=${BRANCH}&per_page=1`),
  ]);
  const run = runs?.workflow_runs?.[0];
  return {
    count: countedChanges(files),
    compared: normalizeCiStatus(run?.status === "completed" ? run.conclusion : run?.status),
    comparedAtIso: run?.updated_at ?? null,
  };
}
