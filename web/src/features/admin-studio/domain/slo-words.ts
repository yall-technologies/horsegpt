export type SloRule = { rule_key: string; label: string; threshold_int: number; enabled: boolean };
export type SloReadings = {
  databaseOk: boolean; openFailedJobs: number | null; linksToFix: number | null;
  aiSpentUsd: number | null; aiCapUsd: number | null; apiKeys: number | null;
};
/** over is null when nothing was measured, so the screen never says "fine" about something it didn't read. */
export type SloLine = { reading: string; limit: string | null; over: boolean | null };

const USD_DECIMALS = 2;
const NOT_KNOWN = "Not known, the reading didn't load";
const usd = (n: number) => `$${n.toFixed(USD_DECIMALS)}`;

function counted(n: number | null, what: string, rule: SloRule): SloLine {
  return { reading: n === null ? NOT_KNOWN : `${what}: ${n}`, limit: `Warns at ${rule.threshold_int}`, over: n === null ? null : n >= rule.threshold_int };
}

/** What was measured for one rule, beside its limit. */
export function sloLine(rule: SloRule, r: SloReadings): SloLine {
  switch (rule.rule_key) {
    case "health_db":
      return { reading: r.databaseOk ? "Answering now" : "Not answering", limit: null, over: !r.databaseOk };
    case "health_ai":
      if (r.aiSpentUsd === null || r.aiCapUsd === null) return { reading: NOT_KNOWN, limit: null, over: null };
      return { reading: `${usd(r.aiSpentUsd)} spent this month`, limit: `Cap ${usd(r.aiCapUsd)}`, over: r.aiSpentUsd >= r.aiCapUsd };
    case "graph_drift":
      return counted(r.linksToFix, "Record links to fix", rule);
    case "dlq_open":
      return counted(r.openFailedJobs, "Failed jobs waiting", rule);
    case "api_error":
      return { reading: r.apiKeys === 0 ? "No one has a key to the public API, so there are no calls to measure" : "Failed calls aren't counted yet", limit: `Warns at ${rule.threshold_int}`, over: null };
    default:
      return { reading: "Nothing measures this yet", limit: `Warns at ${rule.threshold_int}`, over: null };
  }
}
