// Dev-only: checks that scripts/mock-supabase.mjs answers every function and table the app calls, with the real
// backend's names and shapes. Starts the mock on a spare port, finds every .rpc("…") and .from("…") in app/,
// components/ and lib/, calls each one in every sample mode, and fails on:
//   - a name the app calls that the mock says is "not found" (other than the backend's known gaps), or
//   - a sample answer that doesn't match the backend (the mock's own check, code MOCK1), or a crash.
//   node scripts/mock-check.mjs
// scripts/mock-schema.json must be current: `DATABASE_URL=… node scripts/mock-schema-gen.mjs --check`.
import { spawn } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
// From 4200 up: fetch refuses 4190 (and 4045), so a lower range failed about 1 run in 900.
const PORT = 4200 + Math.floor(Math.random() * 700);
const BASE = `http://127.0.0.1:${PORT}`;
const SCHEMA = JSON.parse(readFileSync(new URL("./mock-schema.json", import.meta.url), "utf8"));
// Backend gaps the screens handle as "not switched on yet" (KNOWN_GAPS in contract-check.mjs).
const gapsText = readFileSync(new URL("./contract-check.mjs", import.meta.url), "utf8");
// A name the migrations now define is no gap here: the mock answers it from the schema.
const KNOWN_GAPS = new Set([...(/KNOWN_GAPS = new Set\(\[([\s\S]*?)\]\)/.exec(gapsText)?.[1] ?? "").matchAll(/"([a-z_0-9]+)"/g)].map((m) => m[1]).filter((n) => !SCHEMA.functions[n] && !SCHEMA.tables[n]));
// Functions served by the registry database (REGISTRY_SUPABASE_URL, scripts/mock-services.mjs), not this one.
const REGISTRY = (n) => n.startsWith("horsegpt_horse_");

function files(dir) {
  return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : []; });
}
const src = ["app", "components", "lib"].flatMap((d) => files(join(ROOT, d))).map((f) => readFileSync(f, "utf8")).join("\n");
const rpcs = new Set([...src.matchAll(/\.rpc(?:<[^>]*>)?\(\s*["'`]([a-z_0-9]+)["'`]/g)].map((m) => m[1]).filter((n) => !REGISTRY(n)));
const tables = new Set([...src.matchAll(/(storage\s*)?\.from\(\s*["'`]([a-z_0-9]+)["'`]\s*\)/g)].filter((m) => !m[1]).map((m) => m[2]));
// Storage buckets are read with supabase.storage.from(...) on another line sometimes; leave out bucket names.
for (const b of ["photos", "records", "post-media", "uploads", "care"]) tables.delete(b);

const mock = spawn(process.execPath, ["scripts/mock-supabase.mjs"], { cwd: ROOT, env: { ...process.env, MOCK_SUPABASE_PORT: String(PORT) }, stdio: ["ignore", "pipe", "pipe"] });
let log = "";
mock.stdout.on("data", (d) => (log += d));
mock.stderr.on("data", (d) => (log += d));
for (let i = 0; i < 100 && !log.includes("mock supabase on"); i++) await new Promise((r) => setTimeout(r, 100));
if (!log.includes("mock supabase on")) { console.error(log); process.exit(1); }

// Plausible arguments: the required ones, from their names.
const UUID = "00000000-0000-4000-8000-000000000001";
const guess = (a) => (/^p_(user|profile|animal|event|ticket|conversation|thread|upload|report|fix|id|tie|transfer|page|record|post|batch|horse)$/.test(a) ? UUID
  : /^p_(from|to|occurred_on|start|end|day|date)$/.test(a) ? "2026-12-01" : /^p_(limit|member_no|minutes|size|days)$/.test(a) ? 1 : /^p_(roles|kinds|areas|paths)$/.test(a) ? null : "x");
const args = (name) => Object.fromEntries((SCHEMA.functions[name]?.[0]?.required ?? []).map((a) => [a, guess(a)]));
const headers = { "Content-Type": "application/json", Authorization: "Bearer mock", apikey: "mock" };

const problems = [];
async function sweep(label) {
  for (const name of rpcs) {
    const r = await fetch(`${BASE}/rest/v1/rpc/${name}`, { method: "POST", headers, body: JSON.stringify(args(name)) });
    const text = await r.text();
    if (r.status === 404 && !KNOWN_GAPS.has(name)) problems.push(`${label}: rpc ${name}: not found`);
    if (KNOWN_GAPS.has(name) && r.status !== 404) problems.push(`${label}: rpc ${name}: answered, but the backend doesn't have it yet`);
    if (text.includes("MOCK1") || r.status === 500 && !/sample failure/.test(text)) problems.push(`${label}: rpc ${name}: ${r.status} ${text.slice(0, 200)}`);
  }
  for (const name of tables) {
    const r = await fetch(`${BASE}/rest/v1/${name}?select=*`, { headers });
    const text = await r.text();
    if (r.status === 404 && !KNOWN_GAPS.has(name)) problems.push(`${label}: table ${name}: not found`);
    if (KNOWN_GAPS.has(name) && r.status !== 404) problems.push(`${label}: table ${name}: answered, but the backend doesn't have it yet`);
    if (r.status >= 400 && r.status !== 404 && !/sample failure/.test(text)) problems.push(`${label}: table ${name}: ${r.status} ${text.slice(0, 200)}`);
  }
}
const get = (p) => fetch(`${BASE}${p}`).then((r) => r.text());

try {
  await sweep("default");
  for (const m of ["empty", "big"]) { await get(`/__care?mode=${m}`); await sweep(`care=${m}`); }
  await get("/__care?mode=normal");
  for (const q of ["mode=empty", "mode=before", "sale=1"]) { await get(`/__r5?${q}`); await sweep(`r5 ${q}`); }
  await get("/__r5?mode=normal&sale=0");
  for (const m of ["empty", "new"]) { await get(`/__r6?mode=${m}`); await sweep(`r6=${m}`); }
  await get("/__r6?mode=normal");
  for (const q of ["on=1&admin=1&mode=normal&reset=1", "on=1&admin=0&mode=normal", "on=1&admin=1&mode=empty"]) { await get(`/__r7?${q}`); await sweep(`r7 ${q}`); }
  await get("/__r7?on=0");
  await get("/__r8?mode=empty"); await sweep("r8=empty"); await get("/__r8?mode=normal");
} finally {
  mock.kill();
}
const crash = /TypeError|ReferenceError|Error:/.test(log) ? log.split("\n").filter((l) => /Error/.test(l)).slice(0, 5) : [];
console.log(`checked ${rpcs.size} functions and ${tables.size} tables the app calls (known gaps: ${[...KNOWN_GAPS].join(", ")})`);
if (crash.length) problems.push(...crash.map((l) => `mock log: ${l}`));
if (problems.length) {
  console.log(`\nFAIL: ${problems.length} problem${problems.length === 1 ? "" : "s"}`);
  for (const p of [...new Set(problems)]) console.log(`  ${p}`);
  process.exit(1);
}
console.log("ok: the mock answers every name the app calls, in the backend's shapes");
