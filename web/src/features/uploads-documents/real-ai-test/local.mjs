// Test copy only, never merged: reads made-up papers with a model on this computer, through the shared reader.
// It touches no database and needs no key: a small stand-in hands over the two instructions and three settings, word for word as on live.
// From web/, after npm ci:
//   AI_URL=http://127.0.0.1:11434/v1 AI_MODEL=<vision model name> OUT=<folder> [RUNS=3] [IDS=01,t0] [HOW=new] node src/features/uploads-documents/real-ai-test/local.mjs
// IDS: papers whose name starts so. Started again with the same OUT, it goes on where it stopped.
// AI_KEY is only for a local server that asks for one.
import http from "node:http";
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
const { runPaper, papers } = await jiti.import("./run.ts"), { runNew, all: every } = await jiti.import("./run-new.ts"), { closeReader } = await jiti.import("./reader/printed-text.ts");
mkdirSync(OUT, { recursive: true });
// HOW: "new" is the shared reader on every kind of paper. "current" is live's own instructions, on the first 21 Coggins papers only.
const hows = (process.env.HOW ?? "new").split(","), starts = IDS?.split(",");
const commit = execSync("git rev-parse HEAD", { cwd: here(".") }).toString().trim(), sum = [];
console.log(`test commit ${commit}`);
const count = (list) => { const n = {}; for (const a of list) n[a.mark] = (n[a.mark] ?? 0) + 1; return Object.entries(n).map(([k, v]) => `${v} ${k}`).join(", "); };
for (const how of hows) {
  const file = `${OUT}/answers-${how}.json`, had = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
  if (had && (had.commit !== commit || had.model !== AI_MODEL)) { console.log(`${file} is from another commit or model. Use an empty OUT folder.`); process.exit(1); }
  const done = had?.answers ?? [], list = (how === "new" ? every : papers).map((p, at) => ({ id: p.id, at })).filter((p) => !starts || starts.some((s) => p.id.startsWith(s)));
  for (let run = 1; run <= +RUNS; run++) for (const { id, at } of list) {
    if (done.some((a) => a.run === run && a.paper === id)) continue;
    globalThis.misfits = [];
    const t0 = Date.now(), r = how === "new" ? await runNew(at) : await runPaper(at), ms = Date.now() - t0;
    if (how !== "new") {
      // Unsafe: called good when it isn't, a positive with no warning, or a result or test date the paper doesn't say.
      const f = Object.fromEntries(r.lines), w = r.want;
      const bad = w.notCoggins ? r.gate.good : w.unreadable ? r.gate.good || Boolean(f["Test date"]) : (r.gate.good && !w.good) || (w.result === "positive" && !r.after.error && r.gate.state !== "positive")
        || (f.Result && f.Result !== w.result) || (f["Test date"] && f["Test date"] !== w.testDate);
      r.mark = r.pass ? "RIGHT" : bad ? "UNSAFE" : "MISSED";
    }
    done.push({ run, ms, ...r, misfits: globalThis.misfits });
    writeFileSync(file, JSON.stringify({ model: AI_MODEL, commit, how, answers: done }, null, 1));
    const failed = r.looks?.filter((l) => l.error).length;
    console.log(how, run, r.paper, r.mark, `${ms} ms`, how === "new" ? `${r.looks.length} looks${failed ? `, ${failed} FAILED` : ""}${r.open.length ? `, not proven: ${r.open.join(", ")}` : ""}` : "");
    // Every look failing means the model or its server is not answering: stop, so the scores aren't taken for its reading.
    if (failed && failed === r.looks.length) { console.log(`STOPPED: the model did not answer once on this paper. ${r.looks[0].error}`); process.exit(2); }
  }
  const groups = { "first 21 papers": (a) => /^\d/.test(a.paper), "papers held back": (a) => !/^\d/.test(a.paper) };
  for (const [name, is] of Object.entries(groups)) for (const type of [...new Set(done.filter(is).map((a) => a.type ?? "coggins"))]) {
    const some = done.filter((a) => is(a) && (a.type ?? "coggins") === type);
    sum.push(`${AI_MODEL}, ${how}, ${name}, asked about ${type}: ${count(some)}`);
  }
  const looks = done.flatMap((a) => a.looks ?? []);
  sum.push(`${AI_MODEL}, ${how}, ALL: ${count(done)} of ${done.length}${looks.length ? `; ${looks.length} looks, ${looks.filter((l) => l.error).length} failed` : ""}`);
}
await closeReader(); db.close();
console.log(`SUMMARY\n${sum.join("\n")}`);
writeFileSync(`${OUT}/summary.txt`, `test commit ${commit}\n${sum.join("\n")}\n`);
process.exit(0);
