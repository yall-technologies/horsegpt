// The 100-question answer test. Signs in as an admin test account (password sign-in, never a service key),
// asks the live app each active question through /api/chat, scores the answer and records it.
// Pass = cites at least one source [n] when the question expects one, and contains every expected phrase.
// Env: ANSWER_TEST_EMAIL, ANSWER_TEST_PASSWORD, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, APP_URL
// Optional: ANSWER_TEST_LIMIT (ask only the first N), ANSWER_TEST_NOTES.
// Usage: node scripts/answer-test.mjs
import { createServerClient } from "@supabase/ssr";

const NEED = ["ANSWER_TEST_EMAIL", "ANSWER_TEST_PASSWORD", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "APP_URL"];
const missing = NEED.filter((k) => !process.env[k]);
if (missing.length) {
  console.log(`No question was asked: missing settings ${missing.join(", ")}.`);
  process.exit(1); // a test that asked nothing is never green
}
const env = process.env;
const appUrl = env.APP_URL.replace(/\/+$/, "");
const { protocol, hostname } = new URL(appUrl);
if (protocol !== "https:" && hostname !== "localhost") throw new Error("APP_URL must start with https://, so the sign-in is never sent in the open");
const WAIT_MS = 7000; // chat limit is 10 a minute and 200 a day per member
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The app's front door (proxy.ts) takes the sign-in cookie a browser sends, so this keeps the same cookies, in memory only.
const jar = new Map();
const sb = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  db: { schema: "horsegpt" },
  cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: (list) => { for (const { name, value } of list) if (value) jar.set(name, value); else jar.delete(name); },
  },
});
const { error: signInErr } = await sb.auth.signInWithPassword({ email: env.ANSWER_TEST_EMAIL, password: env.ANSWER_TEST_PASSWORD });
if (signInErr) throw new Error(`Sign-in failed: ${signInErr.message}`);

const limit = Number(env.ANSWER_TEST_LIMIT) || 1000;
const { data: questions, error: qErr } = await sb.from("answer_test_questions")
  .select("id,question,topic,expects_source,expected_contains").eq("active", true).order("id").limit(limit);
if (qErr) throw new Error(`Could not read questions (is this account an admin?): ${qErr.message}`);
if (!questions.length) { console.log("No question was asked: none is switched on."); process.exit(1); }

const { data: runId, error: startErr } = await sb.rpc("answer_test_start", { p_model: env.ANSWER_TEST_MODEL || "app default" });
if (startErr) throw new Error(`Could not start a run: ${startErr.message}`);
console.log(`Run ${runId}: ${questions.length} questions against ${appUrl}`);

async function ask(message) {
  const { data } = await sb.auth.getSession(); // refreshes the cookies when the sign-in has run out
  if (!data.session) throw new Error("Signed out during the run");
  const res = await fetch(`${appUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: [...jar].map(([name, value]) => `${name}=${value}`).join("; ") },
    body: JSON.stringify({ message }),
    redirect: "manual", // a redirect means the app didn't take the question
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

// The app turned the question away before the AI saw it: a redirect, no access, a wrong address, a used-up limit, or
// the AI switched off (a 503 that started no chat). That says nothing about the answers, so the run stops unscored.
const turnedAway = ({ status, body }) =>
  (status >= 300 && status < 400) || [401, 403, 404, 429].includes(status) || (status === 503 && !body.conversationId);

async function finish(notes) {
  const { data, error } = await sb.rpc("answer_test_finish", { p_run: runId, p_notes: notes });
  await sb.auth.signOut({ scope: "local" }); // this sign-in only
  if (error) throw new Error(`Could not finish the run: ${error.message}`);
  return Array.isArray(data) ? data[0] : data;
}

async function stop(asked, why) {
  const note = `Stopped after ${asked} of ${questions.length} questions: ${why}`;
  await finish(note).catch((e) => console.log(e.message));
  console.log(note);
  process.exit(1);
}

let passed = 0;
for (const [i, q] of questions.entries()) {
  if (i > 0) await sleep(WAIT_MS);
  const t0 = Date.now();
  let r;
  try {
    r = await ask(q.question);
    if (r.status === 429) { await sleep(61000); r = await ask(q.question); }
  } catch (e) { await stop(i, e.message); }
  if (turnedAway(r)) await stop(i, `the app turned the question away (${r.status}: ${r.body.error ?? "no reason given"})`);
  const ms = Date.now() - t0;
  const reply = r.body?.reply;
  const answer = reply?.content ?? `ERROR ${r.status}: ${r.body?.error ?? "no reply"}`;
  const sources = Array.isArray(reply?.citations) ? reply.citations : [];
  const cited = sources.length > 0 && /\[\d+\]/.test(answer);
  const lower = answer.toLowerCase();
  const containsAll = (q.expected_contains ?? []).every((s) => lower.includes(String(s).toLowerCase()));
  const ok = Boolean(reply) && (!q.expects_source || cited) && containsAll;
  if (ok) passed++;
  const { error: recErr } = await sb.rpc("answer_test_record", {
    p_run: runId, p_question: q.id, p_answer: answer, p_cited: cited, p_sources: sources,
    p_passed: ok, p_model: reply?.model ?? null, p_ms: ms,
  });
  if (recErr) console.log(`  could not record question ${q.id}: ${recErr.message}`);
  console.log(`${ok ? "pass" : "FAIL"} ${String(i + 1).padStart(3)} [${q.topic}] ${q.question} (${ms} ms${cited ? ", cited" : ""})`);
  // Keep the test account's chat list tidy.
  if (r.body?.conversationId) await sb.rpc("chat_delete", { p_conversation: r.body.conversationId });
}

const row = await finish(env.ANSWER_TEST_NOTES ?? null);
console.log(`\nAnswer test: ${row?.passed ?? passed} of ${row?.total ?? questions.length} passed. Run ${runId}.`);
