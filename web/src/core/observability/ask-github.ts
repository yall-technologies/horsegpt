import "server-only";

const API = "https://api.github.com";
const DEFAULT_REPO = "yall-technologies/horsegpt";
const FETCH_TIMEOUT_MS = 5_000;

export const REPO = (process.env.HORSEGPT_GITHUB_REPO ?? DEFAULT_REPO).trim();
export const githubToken = () => process.env.GITHUB_TOKEN?.trim() || null;

/** One question about our own code on GitHub. Null when it doesn't answer. Never kept here; live-systems keeps the whole reading. */
export async function askGitHub<T>(path: string): Promise<T | null> {
  const token = githubToken();
  try {
    const res = await fetch(`${API}/repos/${REPO}${path}`, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "horsegpt-command-center",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}
