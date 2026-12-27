const AGENT_MAX = 400;

/**
 * Passes on which browser is asking. Sign-in runs on our server, so without this every signed-in device is saved as "node"
 * and a member can't tell their phone from a stranger's on the Sign-in and security screen.
 */
export function deviceHeader(agent: string | null | undefined): Record<string, string> {
  const kept = agent?.trim().slice(0, AGENT_MAX);
  return kept ? { "User-Agent": kept } : {};
}
