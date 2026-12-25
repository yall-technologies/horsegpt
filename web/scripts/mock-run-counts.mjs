// Test-only stand-in for horsegpt_run_counts: one made-up rider and horse have a nightly count, everyone else is counted from their lines.
const COUNTS = { rider: { "tessa quillan": [301, 334], c0ffee000010: [301, 334] }, horse: { "sample quick dash": [198, 217], c0ffee000001: [198, 217] } };

export const runCounts = ({ p_kind, p_refs }) => p_refs.filter((r) => COUNTS[p_kind][r]).map((ref) => ({ ref, runs: COUNTS[p_kind][ref][0], class_results: COUNTS[p_kind][ref][1] }));
