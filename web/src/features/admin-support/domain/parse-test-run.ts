export type TestRunInput = { kind: "chat" | "paper"; real_ai: boolean; model: string; test_set: string; code_version: string; ran_at: string;
  right: number; handed_on: number; unproven: number; wrong: number };

const MODEL_LETTERS = 120;
const SET_LETTERS = 80;
const MOST = 100_000;

/** Turns the typed form into one test run, or a plain reason it can't be saved. The database checks again. */
export function parseTestRun(get: (name: string) => string, now = Date.now()): { run: TestRunInput } | { error: string } {
  const kind = get("kind"), real = get("real_ai"), model = get("model").trim(), set = get("test_set").trim(), code = get("code_version").trim().toLowerCase();
  if (kind !== "chat" && kind !== "paper") return { error: "Pick what was tested." };
  if (real !== "true" && real !== "false") return { error: "Pick who answered: a real AI or a pretend one." };
  if (!model || model.length > MODEL_LETTERS) return { error: "Type the AI model's name." };
  if (set.length < 2 || set.length > SET_LETTERS) return { error: "Type a name for the test questions, 2 to 80 letters." };
  if (!/^[0-9a-f]{7,40}$/.test(code)) return { error: "The code version is 7 to 40 letters and numbers, from 0 to 9 and a to f." };
  const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(get("ran_at")) ? Date.parse(`${get("ran_at").replace(/Z$/, "")}Z`) : NaN;
  if (Number.isNaN(at)) return { error: "Type the day and time it ran." };
  if (at > now) return { error: "That time hasn't come yet. Type it in UTC." };
  const counts = ["right", "handed_on", "unproven", "wrong"].map((k) => (/^\d+$/.test(get(k).trim()) ? Number(get(k)) : NaN));
  const [right = NaN, handed_on = NaN, unproven = NaN, wrong = NaN] = counts;
  if (counts.some((n) => Number.isNaN(n) || n > MOST)) return { error: "Type a whole number for right, handed on, unproven and wrong. Type 0 for none." };
  if (right + handed_on + unproven + wrong === 0) return { error: "All four numbers are 0, so there is nothing to save." };
  return { run: { kind, real_ai: real === "true", model, test_set: set, code_version: code, ran_at: new Date(at).toISOString(), right, handed_on, unproven, wrong } };
}
