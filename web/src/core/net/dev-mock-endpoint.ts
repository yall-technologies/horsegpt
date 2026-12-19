// Dev-only door for the pretend-server click-through tests. They serve a fake AI on this machine (plain http,
// loopback), which the SSRF check rightly refuses. It is let through only when the app runs under `next dev`
// (NODE_ENV "development") AND MOCK_AI_BASE_URL names that exact address. Builds for preview and live always run
// with NODE_ENV "production", so they never take this path; every other address still gets the full check.
export function isDevMockEndpoint(url: string, env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV === "development" && !!env.MOCK_AI_BASE_URL && url === env.MOCK_AI_BASE_URL;
}
