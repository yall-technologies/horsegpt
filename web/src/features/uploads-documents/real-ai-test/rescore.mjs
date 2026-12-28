// Test copy only, never merged: scores saved answers again under this checkout's rule, without asking a model.
// From web/: node src/features/uploads-documents/real-ai-test/rescore.mjs <answers.json> [old]
// "old": the answers came from 7d7025f0, which dropped any result over 20 letters. A blank result there may have been
// a long one, so it is marked ASK AGAIN instead of scored.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const here = (p) => fileURLToPath(new URL(p, import.meta.url)), [file, old] = process.argv.slice(2), ON_DAY = "2026-12-28";
const jiti = createJiti(import.meta.url), { formFromReading, gateCoggins } = await jiti.import("../domain/coggins-scan.ts");
const { cogginsLines } = await jiti.import("../domain/coggins-lines.ts");
const papers = JSON.parse(readFileSync(here("papers.json"), "utf8")), { model, answers } = JSON.parse(readFileSync(file, "utf8"));
const count = { RIGHT: 0, MISSED: 0, UNSAFE: 0, "ASK AGAIN": 0 };
for (const a of answers) {
  const w = papers.find((p) => p.id === a.paper).want, { r, error } = a.after, kind = a.before.kind; // the wanted answer comes from the papers, not the saved file
  const form = formFromReading(r), gate = gateCoggins({ testedOn: form.testDate || null, expiresOn: form.expiresOn || null, result: form.result || null }, ON_DAY);
  const f = Object.fromEntries(cogginsLines(r?.is_coggins ? r : null).map((l) => [l.label, l.value]));
  const pass = !error && (w.notCoggins ? kind !== "coggins" && r?.is_coggins === false
    : kind === "coggins" && r?.is_coggins === true && form.result === w.result && form.testDate === w.testDate && (!w.expiresOn || form.expiresOn === w.expiresOn) && gate.good === w.good);
  const bad = !w.notCoggins ? (gate.good && !w.good) || (w.result === "positive" && !error && gate.state !== "positive")
    || (f.Result && f.Result !== w.result) || (f["Test date"] && f["Test date"] !== w.testDate) : gate.good;
  const mark = old && !error && r?.is_coggins && !r.result ? "ASK AGAIN" : pass ? "RIGHT" : bad ? "UNSAFE" : "MISSED";
  count[mark]++;
  console.log(a.run, a.paper, mark, `${a.ms} ms`, error ?? `read "${r.result}", ${f["Test date"] ?? "no date"}, gate ${gate.state}`, mark === (a.pass ? "RIGHT" : a.unsafe ? "UNSAFE" : "MISSED") ? "" : "(changed)");
}
console.log(`${model}: ${count.RIGHT} of ${answers.length} right, ${count.UNSAFE} unsafe, ${count["ASK AGAIN"]} to ask again`);
