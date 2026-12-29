// Runs a file of member messages through the guided flow. Usage: node run.mjs <set.json> <answers.json>
// AI_MODEL = a model name in Ollama on this computer, or "first" (a pretend AI). TIMES = how often each is asked.
import { readFileSync, writeFileSync } from "node:fs";
import { guidedFlow } from "../../src/features/chat-ai/domain/guided/flow.ts";
import { SPECS } from "../../src/features/chat-ai/domain/guided/actions/specs/index.ts";
import { assumedDay, detailsOf, pinDay } from "../../src/features/chat-ai/domain/guided/actions/details.ts";
import { barnOf } from "./barn.mjs";
import { aiFor } from "./ai.mjs";
import { emergency, limits, questionWords, words } from "./words.mjs";

const [setFile, outFile] = process.argv.slice(2);
const { AI_MODEL: model = "first", AI_URL: url = "http://127.0.0.1:11434", TIMES = "1", IDS = "" } = process.env;
const set = JSON.parse(readFileSync(setFile, "utf8")), { records, load } = barnOf(set);
const only = IDS.split(",").filter(Boolean).map(Number), asks = { n: 0 };
const deps = {
  act: { today: set.today, allowed: new Set(SPECS.map((s) => s.key)), horses: records.horses.rows, load, words, questionWords, limits },
  question: { today: set.today, tz: "America/Chicago", words, ...limits, emergency },
  records: async () => records,
};
/** The card's lines as the member sees them, day and all. */
const shown = (did) => (did?.propose ? [did.propose].flat().map(({ key, args }) => [key, ...detailsOf(pinDay(key, args, set.today), assumedDay(key, args))]) : undefined);
const out = [];
for (const m of set.messages.filter((x) => !only.length || only.includes(x.n))) {
  const got = [];
  for (let i = 0; i < Number(TIMES); i++) {
    const ai = aiFor({ model, url }, m.n * 100 + i), before = m.before ? [{ role: "user", content: m.before }, { role: "assistant", content: "" }] : [];
    const say = (ask) => { asks.n += 1; return ai(ask); };
    const result = await guidedFlow(say, m.text, before, deps).catch((e) => ({ failed: e.message }));
    got.push(typeof result === "object" && "did" in result ? { ...result, card: shown(result.did) } : result);
  }
  out.push({ ...m, got });
  writeFileSync(outFile, JSON.stringify({ model, set: setFile, asks: asks.n, out }, null, 1));
}
console.log(`${out.length} messages, ${asks.n} asks, model ${model}. Answers: ${outFile}`);
