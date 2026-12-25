/** The launch checks and how many are proven across the whole app, counted from the gate's own list. */
export function countChecks(registry: string): { proven: number; total: number } | null {
  const states = [...registry.matchAll(/\bid: SAAS-\d{3}\b[^\n]*\bstate: (\w+)/g)].map((m) => m[1]);
  return states.length ? { proven: states.filter((s) => s === "proven").length, total: states.length } : null;
}
