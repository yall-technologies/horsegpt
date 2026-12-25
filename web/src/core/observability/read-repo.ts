import "server-only";
import { ciFromRuns, type CheckRun } from "./check-runs";
import type { CommandCenterPrItem, CommandCenterRepoSnapshot } from "./commandCenterSnapshot";

const API = "https://api.github.com";
const DEFAULT_REPO = "yall-technologies/horsegpt";
const BRANCH = "main";
const FETCH_TIMEOUT_MS = 5_000;
const SHORT_SHA = 7;
const MAX_MESSAGE = 120;
const LISTED = 6;
const PAGE = 100;
// GitHub allows 60 questions an hour without a key and 5,000 with one. One reading here takes up to 8.
const KEEP_WITH_KEY_S = 60;
const KEEP_WITHOUT_KEY_S = 600;

type Commit = { sha?: string; commit?: { message?: string; committer?: { date?: string }; author?: { date?: string } } };
type Pull = { number?: number; title?: string; html_url?: string; draft?: boolean; updated_at?: string; head?: { ref?: string; sha?: string } };

async function ask<T>(path: string, token: string | undefined): Promise<T | null> {
  try {
    const res = await fetch(`${API}${path}`, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "horsegpt-command-center",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      next: { revalidate: token ? KEEP_WITH_KEY_S : KEEP_WITHOUT_KEY_S },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

function firstLine(text: string | undefined): string | null {
  const line = text?.split("\n")[0]?.trim() ?? "";
  return line.length > MAX_MESSAGE ? `${line.slice(0, MAX_MESSAGE)}...` : line || null;
}

/** The newest saved code, the code this site was built from, and the changes still waiting. */
export async function readRepo(): Promise<CommandCenterRepoSnapshot> {
  const slug = (process.env.HORSEGPT_GITHUB_REPO ?? DEFAULT_REPO).trim();
  const [owner = "", name = ""] = slug.split("/");
  const token = process.env.GITHUB_TOKEN?.trim() || undefined;
  const siteCommitSha = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, SHORT_SHA) || null;
  const [commit, pulls] = await Promise.all([
    ask<Commit>(`/repos/${slug}/commits/${BRANCH}`, token),
    ask<Pull[]>(`/repos/${slug}/pulls?state=open&per_page=${PAGE}`, token),
  ]);
  const listed = Array.isArray(pulls) ? pulls : null;
  const openPrs = await Promise.all((listed ?? []).slice(0, LISTED).map(async (pr): Promise<CommandCenterPrItem> => {
    const checks = pr.head?.sha
      ? await ask<{ check_runs?: CheckRun[] }>(`/repos/${slug}/commits/${pr.head.sha}/check-runs?per_page=${PAGE}`, token)
      : null;
    return {
      number: pr.number ?? 0,
      title: pr.title ?? "Untitled pull request",
      branch: pr.head?.ref ?? "unknown",
      url: pr.html_url ?? `https://github.com/${slug}/pulls`,
      ciStatus: ciFromRuns(checks?.check_runs),
      updatedAtIso: pr.updated_at ?? null,
      draft: Boolean(pr.draft),
    };
  }));
  return {
    status: commit && listed ? "live" : "degraded",
    owner,
    name,
    defaultBranch: BRANCH,
    latestCommitSha: commit?.sha?.slice(0, SHORT_SHA) ?? null,
    latestCommitMessage: firstLine(commit?.commit?.message),
    latestCommitAtIso: commit?.commit?.committer?.date ?? commit?.commit?.author?.date ?? null,
    siteCommitSha,
    openPrCount: listed?.length ?? 0,
    openPrs,
    note: commit && listed ? null : "GitHub didn't answer everything. It tries again by itself.",
  };
}
