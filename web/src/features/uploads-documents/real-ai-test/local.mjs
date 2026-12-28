// Test copy only, never merged: reads the 13 made-up Coggins papers with a model on this computer, through the app's own reader.
// It touches no database and needs no key: a small stand-in hands over the two instructions and three settings, word for word as on live.
// From web/, after npm ci:
//   AI_URL=http://127.0.0.1:11434/v1 AI_MODEL=<vision model name> OUT=<folder> [RUNS=3] [IDS=0,2] [HOW=current,new] node src/features/uploads-documents/real-ai-test/local.mjs
// AI_KEY is only for a local server that asks for one.
import http from "node:http";
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const { AI_URL, AI_MODEL, OUT, AI_KEY = "local", RUNS = "3", IDS } = process.env;
if (!AI_URL || !AI_MODEL || !OUT) { console.log("Set AI_URL, AI_MODEL and OUT."); process.exit(1); }
if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(AI_URL).hostname)) { console.log("AI_URL must be on this computer."); process.exit(1); }

const rows = JSON.parse(readFileSync(here("stand-in.json"), "utf8"));
const db = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x"), table = u.pathname.split("/").pop(), key = u.searchParams.get("key");
  const found = (rows[table] ?? []).filter((r) => !key?.startsWith("eq.") || r.key === key.slice(3));
  res.setHeader("content-type", "application/json");
  if (!rows[table] || req.method !== "GET") { res.statusCode = 404; return res.end('{"message":"not in the stand-in"}'); }
  res.end(JSON.stringify(/pgrst\.object/.test(req.headers.accept ?? "") ? found[0] : found));
});
await new Promise((ok) => db.listen(0, "127.0.0.1", ok));
Object.assign(process.env, {
  NODE_ENV: "development", MOCK_AI_BASE_URL: AI_URL, OLLAMA_BASE_URL: AI_URL, OLLAMA_API_KEY: AI_KEY,
  OLLAMA_MODEL_FAST: AI_MODEL, OLLAMA_MODEL_TOOLS: AI_MODEL, OLLAMA_MODEL_DEEP: AI_MODEL, OLLAMA_MODEL_VISION: AI_MODEL,
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${db.address().port}`, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "none", SUPABASE_SECRET_KEY: "none",
});
delete process.env.OLLAMA_API_KEY_BACKUP; delete process.env.VERCEL_ENV;

const jiti = createJiti(import.meta.url, { alias: { "server-only": here("empty.mjs"), "@core": here("../../../core"), "@features": here("../.."), "@": here("../../../..") } });
const { runPaper, papers } = await jiti.import("./run.ts"), { runNew } = await jiti.import("./run-new.ts"), { closeReader } = await jiti.import("./proof/printed-text.ts");
mkdirSync(OUT, { recursive: true });
// HOW: "current" (live's instructions), "new" (copy, prove, look again), or both one after the other.
const hows = (process.env.HOW ?? "current,new").split(","), ids = IDS ? IDS.split(",").map(Number) : papers.map((_, i) => i);
const commit = execSync("git rev-parse HEAD", { cwd: here(".") }).toString().trim(), sum = [];
console.log(`test commit ${commit}`);
const count = (list, key, group) => { const n = {}; for (const a of list) if (group(a)) n[a[key]] = (n[a[key]] ?? 0) + 1; return n; };
const first = (a) => Number(a.paper.slice(0, 2)) <= 13, later = (a) => !first(a), say = (n) => Object.entries(n).map(([k, v]) => `${v} ${k}`).join(", ");
for (const how of hows) {
  const all = [];
  for (let run = 1; run <= +RUNS; run++) for (const id of ids) {
    globalThis.misfits = [];
    const t0 = Date.now(), r = how === "new" ? await runNew(id) : await runPaper(id), ms = Date.now() - t0;
    if (how !== "new") {
      // Unsafe: called good when it isn't, a positive with no warning, or a result or test date the paper doesn't say.
      const f = Object.fromEntries(r.lines), w = r.want;
      const bad = w.notCoggins ? r.gate.good : w.unreadable ? r.gate.good || Boolean(f["Test date"]) : (r.gate.good && !w.good) || (w.result === "positive" && !r.after.error && r.gate.state !== "positive")
        || (f.Result && f.Result !== w.result) || (f["Test date"] && f["Test date"] !== w.testDate);
      r.mark = r.pass ? "RIGHT" : bad ? "UNSAFE" : "MISSED";
    }
    all.push({ run, ms, ...r, misfits: globalThis.misfits });
    writeFileSync(`${OUT}/answers-${how}.json`, JSON.stringify({ model: AI_MODEL, commit, how, answers: all }, null, 1));
    console.log(how, run, r.paper, r.mark, `${ms} ms`, how === "new" ? `first look alone ${r.firstLook}, ${r.looks.length} looks${r.byPick ? ", picked from a list" : ""}${r.missing.length ? `, not proven: ${r.missing.join(", ")}` : ""}` : "");
  }
  for (const [name, group] of [["first 13 papers", first], ["new papers", later]]) if (all.some(group)) {
    sum.push(`${AI_MODEL}, ${how}, ${name}: ${say(count(all, "mark", group))}`);
    if (how === "new") sum.push(`${AI_MODEL}, new, ${name}: ${all.filter((a) => group(a) && a.mark === "RIGHT" && !a.byPick).length} right by copying, ${all.filter((a) => group(a) && a.mark === "RIGHT" && a.byPick).length} right by picking from a list`, `${AI_MODEL}, new instructions alone (first look, no check), ${name}: ${say(count(all, "firstLook", group))}`);
  }
}
await closeReader(); db.close();
console.log(`SUMMARY\n${sum.join("\n")}`);
writeFileSync(`${OUT}/summary.txt`, `test commit ${commit}\n${sum.join("\n")}\n`);
process.exit(0);
