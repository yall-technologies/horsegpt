// AI speed and accuracy as Admin sees it: which runs to put side by side, and whether a target is met. Pure, unit-tested.
export type Part = "chat" | "paper";
export type SpeedRow = {
  area: Part; model: string | null; day: string | null; tries: number; failed: number; stopped: number; try_typical_ms: number | null; try_slow_ms: number | null;
  answers: number; answer_typical_ms: number | null; answer_slow_ms: number | null; first_typical_ms: number | null; first_slow_ms: number | null;
};
type Average = number | string | null;
/** The finished chat answers whose times were logged. There is none until the first one is. */
export type AnswerTimes = {
  answers: number; sign_typical_ms: number | null; sign_slow_ms: number | null; before_typical_ms: number | null; before_slow_ms: number | null;
  lookup_typical_ms: number | null; lookup_slow_ms: number | null; first_typical_ms: number | null; first_slow_ms: number | null;
  total_typical_ms: number | null; total_slow_ms: number | null; ai_calls: Average; lookups: Average; tries: Average;
  tokens_read: number | null; tokens_written: number | null; tokens_per_second: Average; from_ai: number; from_small_ai: number; from_saved: number;
};
export type TestRun = {
  id: string; kind: Part; real_ai: boolean; model: string | null; code_version: string | null; test_set: string | null; started_at: string;
  passed: number | null; total: number | null; right_count: number | null; handed_on: number | null; unproven: number | null; wrong: number | null;
};
export type Mark = "met" | "missed" | "unknown";

const MS = 1000;
export const seconds = (ms: number | null | undefined) => (ms == null ? null : ms / MS);

/** A number that isn't there is "unknown", never met. */
export function mark(now: number | null, target: number, better: "less" | "more" = "less"): Mark {
  if (now == null) return "unknown";
  return (better === "less" ? now <= target : now >= target) ? "met" : "missed";
}

/** The run was sorted into right, handed on, unproven and wrong. Older runs only know passed and total. */
export const sorted = (r: TestRun) => r.wrong != null;

/** The newest sorted run a real AI answered. A stand-in's run never counts toward a target. */
export const newestReal = (runs: readonly TestRun[], kind: Part) => runs.find((r) => r.kind === kind && r.real_ai && sorted(r)) ?? null;

/** What makes two runs hard to compare, in the order Admin should read it. */
export function differences(before: TestRun, after: TestRun): ("questions" | "pretend" | "model")[] {
  const out: ("questions" | "pretend" | "model")[] = [];
  if (before.test_set !== after.test_set || before.total !== after.total) out.push("questions");
  if (before.real_ai !== after.real_ai) out.push("pretend");
  if (before.model !== after.model) out.push("model");
  return out;
}

/** The two runs to show side by side. Runs come newest first. Without a pick: the newest, and the earlier one most like it. */
export function pair(runs: readonly TestRun[], kind: Part, pick: { before?: string; after?: string } = {}): { before: TestRun | null; after: TestRun | null } {
  const list = runs.filter((r) => r.kind === kind && sorted(r));
  const after = list.find((r) => r.id === pick.after) ?? list[0] ?? null;
  if (!after) return { before: null, after: null };
  const chosen = list.find((r) => r.id === pick.before && r.id !== after.id);
  const earlier = list.slice(list.indexOf(after) + 1);
  const alike = [...earlier].sort((a, b) => differences(a, after).length - differences(b, after).length)[0];
  const sameQuestions = earlier.find((r) => !differences(r, after).includes("questions") && r.real_ai === after.real_ai && r.model === after.model)
    ?? earlier.find((r) => !differences(r, after).includes("questions") && r.real_ai === after.real_ai);
  return { before: chosen ?? sameQuestions ?? alike ?? null, after };
}

export const share = (n: number | null, total: number | null) => (n == null || !total ? null : Math.round((n / total) * 100));
