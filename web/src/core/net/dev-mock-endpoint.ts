// Test-only door for the fake AI. The pretend-server and GitHub click-through tests serve a fake AI on the test
// machine, which the SSRF check rightly refuses. It is let through only when MOCK_AI_BASE_URL names that exact
// address AND the app runs as a test: under `next dev` (NODE_ENV "development"), or inside a GitHub Actions run
// that is not on Vercel (Kinnon, Dec 19: yes to a test-only fake AI account for the GitHub chat tests).
// Preview and live run on Vercel, so they never take this path; every other address still gets the full check.
type Env = Record<string, string | undefined>;

const isTestRun = (env: Env) => env.NODE_ENV === "development" || (env.GITHUB_ACTIONS === "true" && !env.VERCEL);

export function isDevMockEndpoint(url: string, env: Env = process.env): boolean {
  return isTestRun(env) && !!env.MOCK_AI_BASE_URL && url === env.MOCK_AI_BASE_URL;
}
