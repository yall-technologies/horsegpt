import { classRules, CODES, DRAW, eventRuns, LONG, TWO_SPORTS } from "./mock-event-runs.mjs";

// Test-only stand-in for horsegpt_run_counts: one made-up rider and horse have a nightly count, everyone else is counted from their lines.
const COUNTS = { rider: { "tessa quillan": [301, 334], c0ffee000010: [301, 334] }, horse: { "sample quick dash": [198, 217], c0ffee000001: [198, 217] } };

const runCounts = ({ p_kind, p_refs }) => p_refs.filter((r) => COUNTS[p_kind][r]).map((ref) => ({ ref, runs: COUNTS[p_kind][ref][0], class_results: COUNTS[p_kind][ref][1] }));

// Test-only stand-in for horsegpt_event_counts: the long show, with poles, practice and a draw list beside its barrel runs.
const row = (sport, counts_as, runs, class_results = runs) => ({ sport, counts_as, runs, class_results });
const DRAW_ONLY = [row("Barrel racing", "Running order", 6)];
const TWO = [{ ...row("Breakaway", null, 1), classes: ["Sample Breakaway"] }, { ...row("Barrel racing", null, 1), classes: ["Sample Open"] }];
const eventCounts = ({ p_src, p_ref }) => (p_src === "barrel" && p_ref === TWO_SPORTS.ref ? TWO : p_src === "barrel" && p_ref === "draw-sample" ? DRAW_ONLY : p_src === "barrel" && p_ref === "long-sample"
  ? [row("Barrel racing", null, 2101, 2102), row("Poles", null, 12), row("Barrel racing", "Exhibition", 30), row("Barrel racing", "Running order", 5)] : []);

export const LONG_SHOWS = [LONG, DRAW, CODES, TWO_SPORTS];
export { TWO_SPORTS_RIDER } from "./mock-event-runs.mjs";
export const RUN_READS = { horsegpt_event_runs: eventRuns, horsegpt_run_counts: runCounts, horsegpt_event_counts: eventCounts, horsegpt_class_rules: classRules };
