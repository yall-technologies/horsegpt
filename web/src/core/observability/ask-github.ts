import "server-only";

const API = "https://api.github.com";
const DEFAULT_REPO = "yall-technologies/horsegpt";
const FETCH_TIMEOUT_MS = 5_000;
// GitHub allows 60 questions an hour without a key and 5,000 with one. One reading of Live numbers takes up to 12.
const KEEP_WITH_KEY_S = 60;
const KEEP_WITHOUT_KEY_S = 900;

export const REPO = (process.env.HORSEGPT_GITHUB_REPO ?? DEFAULT_REPO).trim();

/** One question about our own code on GitHub. Null when it doesn't answer. */
export async function askGitHub<T>(path: string): Promise<T | null> {
  const token = process.env.GITHUB_TOKEN?.trim();
  try {
    const res = await fetch(`${API}/repos/${REPO}${path}`, {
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
