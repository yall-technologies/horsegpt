import "server-only";
import { REPO, askGitHub } from "./ask-github";
import { ciFromRuns, type CheckRun } from "./check-runs";
import { normalizeCiStatus, type CommandCenterPrItem, type CommandCenterRepoSnapshot } from "./commandCenterSnapshot";

const BRANCH = "main";
const SHORT_SHA = 7;
const MAX_MESSAGE = 120;
const LISTED = 5;
const PAGE = 100;
const BUILDER = "Vercel"; // the name Vercel reports its builds under

type Commit = { sha?: string; commit?: { message?: string; committer?: { date?: string }; author?: { date?: string } } };
type Pull = { number?: number; title?: string; html_url?: string; draft?: boolean; updated_at?: string; head?: { ref?: string; sha?: string } };
type Statuses = { statuses?: { context?: string; state?: string; updated_at?: string }[] };

/** The change's own title. "Merge pull request #92 from ..." says nothing, so a merge uses the line under it. */
function title(message: string | undefined): string | null {
  const lines = (message ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const line = (/^Merge pull request/.test(lines[0] ?? "") ? lines[1] : undefined) ?? lines[0] ?? "";
  return line.length > MAX_MESSAGE ? `${line.slice(0, MAX_MESSAGE)}...` : line || null;
}

async function withChecks(pr: Pull): Promise<CommandCenterPrItem> {
  const checks = pr.head?.sha ? await askGitHub<{ check_runs?: CheckRun[] }>(`/commits/${pr.head.sha}/check-runs?per_page=${PAGE}`) : null;
  return {
    number: pr.number ?? 0,
    title: pr.title ?? "Untitled pull request",
    branch: pr.head?.ref ?? "unknown",
    url: pr.html_url ?? `https://github.com/${REPO}/pulls`,
    ciStatus: ciFromRuns(checks?.check_runs),
    updatedAtIso: pr.updated_at ?? null,
    draft: Boolean(pr.draft),
  };
}

/** The newest saved code, Vercel's build of it, and the changes still waiting. Null when GitHub doesn't answer the first question. */
export async function readRepo(): Promise<CommandCenterRepoSnapshot | null> {
  const commit = await askGitHub<Commit>(`/commits/${BRANCH}`);
  if (!commit) return null;
  const [owner = "", name = ""] = REPO.split("/");
  const [statuses, pulls] = await Promise.all([
    askGitHub<Statuses>(`/commits/${BRANCH}/status`),
    askGitHub<Pull[]>(`/pulls?state=open&per_page=${PAGE}`),
  ]);
  const listed = Array.isArray(pulls) ? pulls : null;
  const build = statuses?.statuses?.find((s) => s.context === BUILDER);
  const whole = Boolean(statuses && listed);
  return {
    status: whole ? "live" : "degraded",
    readAtIso: null,
    owner,
    name,
    defaultBranch: BRANCH,
    latestCommitSha: commit.sha?.slice(0, SHORT_SHA) ?? null,
    latestCommitMessage: title(commit.commit?.message),
    latestCommitAtIso: commit.commit?.committer?.date ?? commit.commit?.author?.date ?? null,
    siteCommitSha: null,
    siteBuild: normalizeCiStatus(build?.state),
    siteBuildAtIso: build?.updated_at ?? null,
    openPrCount: listed?.length ?? 0,
    openPrs: await Promise.all((listed ?? []).slice(0, LISTED).map(withChecks)),
    note: whole ? null : "GitHub didn't answer everything. It tries again by itself.",
  };
}
