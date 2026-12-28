// Asks the questions as the test member, three at a time, and saves every answer. See run.sh.
import { createServerClient } from "@supabase/ssr"; import pg from "pg"; import { readFileSync, writeFileSync } from "node:fs";
const B = process.env.APP ?? "http://localhost:3100", AT_ONCE = +(process.env.AT_ONCE ?? 3), OUT = `${process.env.OUT}/answers.json`;
const jar = new Map(); const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (l) => l.forEach((c) => jar.set(c.name, c.value)) } });
const { error } = await sb.auth.signInWithPassword({ email: "e2e.member@example.test", password: "test-password-1234" });
if (error) { console.log("sign-in failed:", error.message); process.exit(1); }
const cookie = () => [...jar].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; ");
// The app here is a development server and can run out of memory partway: wait for it to come back, then ask again.
const appUp = async () => { for (let i = 0; i < 90; i++) { if (await fetch(`${B}/sign-in`).then((r) => r.ok).catch(() => false)) return; await new Promise((r) => setTimeout(r, 1000)); } };
await appUp();
const db = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL }); await db.connect();
const todo = JSON.parse(readFileSync(new URL("questions.json", import.meta.url), "utf8")).filter((q) => !process.env.IDS || process.env.IDS.split(",").includes(String(q.id))).slice(0, +process.env.LIMIT), out = []; let bad = 0;
// The way the chat screen asks: the answer arrives in pieces. `code` is true if any piece ever showed lookup code.
async function read(x) {
  const body = await x.text(), events = body.trim().split("\n").map((l) => { try { return JSON.parse(l); } catch { return {}; } });
  const end = events.findLast((e) => e.type === "done" || e.type === "error") ?? events.at(-1) ?? {};
  let screen = "", code = false;
  for (const e of events) { if (e.type === "step") screen = ""; if (e.type === "text") { screen += e.text; code ||= screen.includes("<tool_call"); } }
  return { status: x.status, body: end, code, tools: events.filter((e) => e.type === "tool").map((e) => e.name ?? e.tool ?? e.label) };
}
const post = (q) => fetch(`${B}/api/chat`, { method: "POST", headers: { "content-type": "application/json", cookie: cookie(), origin: B }, body: JSON.stringify({ message: q.question, stream: true }), signal: AbortSignal.timeout(180000) })
    .then(read).catch((e) => ({ status: 0, body: { error: String(e).slice(0, 200) } }));
async function ask(q) {
  await db.query("delete from horsegpt_lockbox.question_log"); let t = Date.now(), r = await post(q);
  if (r.status === 0) { console.log("app went away, asking again:", q.id, r.body.error); await appUp(); t = Date.now(); r = await post(q); }
  const a = r.body?.reply, text = a?.content ?? `ERROR ${r.status}: ${r.body?.error ?? "no reply"}`, cites = Array.isArray(a?.citations) ? a.citations : [];
  bad = a ? 0 : bad + 1; const ok = !!a && (!q.src || (cites.length > 0 && /\[\d+\]/.test(text))) && (q.exp ?? []).every((s) => text.toLowerCase().includes(s.toLowerCase()));
  out.push({ ...q, ok, code: r.code ?? false, ms: Date.now() - t, status: r.status, text, cites, actions: a?.actions ?? [], tools: r.tools ?? [] });
  writeFileSync(OUT, JSON.stringify(out.sort((x, y) => x.id - y.id))); console.log(ok ? "pass" : "FAIL", q.id, r.status, Date.now() - t);
}
await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (let q; (q = todo.shift()); ) { await ask(q); if (bad >= 10) { todo.length = 0; console.log("stopped: 10 in a row with no answer"); } } }));
await db.end(); console.log(`script score ${out.filter((o) => o.ok).length} of ${out.length}`);
