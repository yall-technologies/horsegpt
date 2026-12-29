// Moving to the next AI (change file 20261226169920): Admin's order is kept for every kind of failure, on every kind of
// job, and what gets saved is the model's own id with the account's name beside it. Runs the app's own code; the
// services are pretend and nothing leaves this machine.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import "../fixtures/app-code.mjs";
import { setWorld, world } from "../fixtures/ai-world.mjs";

const { z } = await import("zod");
const { answer, streamAnswer, extractJson, readStructured, embedTexts, testAccount, BACKUP_BADGE } = await import("@core/ai");
const { takeNext, accountSaidNo, mayMoveOn } = await import("@core/ai/failover");

const ONE = "8.8.8.8", TWO = "9.9.9.9", THREE = "1.0.0.1"; // any public addresses: the pretend world answers them
const SAY = '{"ok":true}', MODEL = "gemma4:31b";
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const says = (status) => async () => json({ error: { message: "sample trouble" } }, status);
// Never answers. The timer only keeps the test running: the app's own waits don't.
const silent = (_url, init) => new Promise((_, no) => { const stay = setInterval(() => {}, 1000); init.signal.addEventListener("abort", () => { clearInterval(stay); no(init.signal.reason); }); });
const works = async (url, init) => {
  const body = JSON.parse(init.body);
  if (url.pathname.endsWith("/embeddings")) return json({ data: body.input.map((_, index) => ({ index, embedding: [0.5, 0.25] })), usage: { prompt_tokens: 3 } });
  const said = { id: "x", created: 1, model: "sample" };
  if (!body.stream) return json({ ...said, choices: [{ index: 0, message: { role: "assistant", content: SAY }, finish_reason: "stop" }] });
  const line = (delta, finish_reason = null) => `data: ${JSON.stringify({ ...said, choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
  return new Response(line({ role: "assistant", content: SAY }) + line({}, "stop") + "data: [DONE]\n\n", { headers: { "Content-Type": "text/event-stream" } });
};
// Picks up at once, then says nothing more.
const picksUpOnly = async (_url, init) => { const stay = setInterval(() => {}, 1000); return new Response(new ReadableStream({ start(c) { init.signal.addEventListener("abort", () => { clearInterval(stay); try { c.error(init.signal.reason); } catch { /* closed already */ } }); } }), { headers: { "Content-Type": "text/event-stream" } }); };
const seat = (host, priority, more = {}) => ({ account_id: `id-${host}`, account_label: `Barn AI (${host}) backup`, kind: "ollama", base_url: `https://${host}/v1`, share_of_traffic: 100, model_id: MODEL, priority, api_key: "sample", timeout_ms: null, ...more });
const pool = (services, seats, how = {}) => setWorld({ cloud: true, services, pool: seats, ...how });

const ask = { system: "s", messages: [{ role: "user", content: "Sample question" }], tools: {}, job: "chat" };
const streamed = async () => { let done, text = ""; for await (const e of streamAnswer({ ...ask, signal: new AbortController().signal })) { if (e.type === "text") text += e.text; if (e.type === "done") done = e; } assert.equal(text, SAY); return done; };
const JOBS = [
  ["chat as it is written", streamed],
  ["a whole answer", () => answer(ask)],
  ["learning facts", () => extractJson({ job: "facts", system: "s", prompt: "p", parse: (t) => { try { return JSON.parse(t); } catch { return null; } } })],
  ["reading papers", () => readStructured({ job: "papers", system: "s", messages: ask.messages, schema: z.object({ ok: z.boolean() }) })],
  ["look-up numbers", () => embedTexts({ texts: ["a", "b"] })],
];

for (const [name, run] of JOBS) {
  test(`${name}: a 401, 402, 429 or 5xx from the first moves on to the second, then the third`, async () => {
    for (const status of [401, 402, 429, 500, 502, 503, 504]) {
      pool({ [ONE]: says(status), [TWO]: works }, [seat(ONE, 1), seat(TWO, 2)]);
      const got = await run();
      assert.deepEqual(world.asked, [ONE, TWO], `after ${status}`);
      assert.equal(got.model, MODEL);
      pool({ [ONE]: says(status), [TWO]: says(status), [THREE]: works }, [seat(THREE, 3), seat(TWO, 2), seat(ONE, 1)]);
      await run();
      assert.deepEqual(world.asked, [ONE, TWO, THREE], `three in Admin's order, after ${status}`);
    }
  });
  test(`${name}: the model's own id is saved apart from the account's name, on a failure too`, async () => {
    pool({ [ONE]: says(429), [TWO]: works }, [seat(ONE, 1), seat(TWO, 2)]);
    await run();
    assert.deepEqual(world.saved.map((r) => [r.provider, r.model, r.outcome === "failed"]), [[`Barn AI (${ONE}) backup`, MODEL, true], [`Barn AI (${TWO}) backup`, MODEL, false]]);
  });
}

test("a silent AI is left after its own wait, on every kind of job", async () => {
  for (const [name, run] of JOBS) {
    pool({ [ONE]: silent, [TWO]: works }, [seat(ONE, 1, { timeout_ms: 500 }), seat(TWO, 2)]);
    const t0 = performance.now();
    await run();
    const ms = performance.now() - t0;
    assert.deepEqual(world.asked, [ONE, TWO], name);
    assert.ok(ms >= 450 && ms < 3000, `${name} took ${ms} ms`);
  }
});

test("chat: an AI that picks up and then says nothing is left after the same wait", async () => {
  pool({ [ONE]: picksUpOnly, [TWO]: works }, [seat(ONE, 1, { timeout_ms: 500 }), seat(TWO, 2)]);
  const t0 = performance.now();
  await streamed();
  assert.deepEqual(world.asked, [ONE, TWO]);
  assert.ok(performance.now() - t0 < 3000);
});

test("with no wait of its own, the wait in Settings counts", async () => {
  for (const [run, key] of [[JOBS[0][1], "ai_first_word_seconds"], [JOBS[1][1], "ai_whole_reply_seconds"], [JOBS[3][1], "ai_paper_reply_seconds"]]) {
    pool({ [ONE]: silent, [TWO]: works }, [seat(ONE, 1), seat(TWO, 2)], { settings: { [key]: key === "ai_first_word_seconds" ? 1 : 5 } });
    await run();
    assert.deepEqual(world.asked, [ONE, TWO], key);
  }
});

test("a refusal costs no wait: the next AI is asked at once", async () => {
  pool({ [ONE]: says(402), [TWO]: works }, [seat(ONE, 1), seat(TWO, 2)]);
  const t0 = performance.now();
  await answer(ask);
  assert.ok(performance.now() - t0 < 400);
});

test("an account that said no isn't asked again while another account waits", async () => {
  for (const [status, order] of [[401, [ONE, TWO]], [402, [ONE, TWO]], [403, [ONE, TWO]], [429, [ONE, ONE, TWO]], [500, [ONE, ONE, TWO]]]) {
    pool({ [ONE]: says(status), [TWO]: works }, [seat(ONE, 1), seat(ONE, 2, { model_id: "second" }), seat(TWO, 3)]);
    await answer(ask);
    assert.deepEqual(world.asked, order, String(status));
  }
});

test("its other models still get their turn when no other account is left", async () => {
  let n = 0;
  pool({ [ONE]: (url, init) => (n++ ? works(url, init) : says(402)()) }, [seat(ONE, 1), seat(ONE, 2, { model_id: "second" })]);
  assert.equal((await answer(ask)).model, "second");
});

test("the member is told a backup answered only when one did", async () => {
  pool({ [ONE]: works }, [seat(ONE, 1)]);
  assert.equal((await answer(ask)).backup, false);
  assert.equal((await streamed()).backup, false);
  pool({ [ONE]: says(500), [TWO]: works }, [seat(ONE, 1), seat(TWO, 2)]);
  const got = await answer(ask);
  assert.equal(got.backup, true);
  assert.ok(got.modelLabel.endsWith(BACKUP_BADGE));
  assert.equal((await streamed()).backup, true);
});

test("the built-in backup key is saved as ollama-backup beside the clean model id", async () => {
  process.env.OLLAMA_API_KEY_BACKUP = "sample-backup";
  try {
    let n = 0;
    setWorld({ cloud: true, settings: { ai_platform_first_key: 1 }, services: { "ollama.com": (url, init) => (n++ ? works(url, init) : says(500)()) } });
    const { model } = await JOBS[3][1]();
    assert.deepEqual(world.saved.map((r) => r.provider), ["ollama", "ollama-backup"]);
    assert.equal(world.saved[1].model, model);
    const rules = readdirSync(new URL("../../supabase/migrations/", import.meta.url)).filter((f) => f.endsWith(".sql"))
      .map((f) => /extraction_jobs_model_check"? CHECK \(.*?~ '([^']+)'/.exec(readFileSync(new URL(`../../supabase/migrations/${f}`, import.meta.url), "utf8"))?.[1]).find(Boolean);
    assert.match(model, new RegExp(rules), "the paper queue takes the name as it is");
  } finally { delete process.env.OLLAMA_API_KEY_BACKUP; }
});

test("numbers from two models are never mixed: only the same model stands in", async () => {
  pool({ [ONE]: says(500), [TWO]: works, [THREE]: works }, [seat(ONE, 1), seat(TWO, 2, { model_id: "other" }), seat(THREE, 3)]);
  assert.deepEqual(await embedTexts({ texts: ["a", "b"] }), { vectors: [[0.5, 0.25], [0.5, 0.25]], model: MODEL });
  assert.deepEqual(world.asked, [ONE, THREE]);
  pool({ [TWO]: works }, [seat(ONE, 1), seat(TWO, 2, { model_id: "other" })]);
  assert.equal((await embedTexts({ texts: ["a"], model: "other" })).model, "other");
});

const account = { label: "Barn AI", base_url: `https://${ONE}/v1`, runs_on: "cloud", model: MODEL, key: "sample", embeds: false };
test("Test connection says in one word how it went, and asks nothing of cloud while cloud is off", async () => {
  const said = async (service, more = {}, how = {}) => { pool({ [ONE]: service }, [], how); return (await testAccount({ ...account, ...more })).result; };
  assert.equal(await said(works), "ok");
  assert.equal(await said(works, { embeds: true }), "ok");
  assert.deepEqual([world.saved[0].provider, world.saved[0].model, world.saved[0].job], ["Barn AI", MODEL, "test:test"]);
  assert.deepEqual([await said(says(401)), await said(says(402)), await said(says(404)), await said(says(429)), await said(says(503))], ["key_refused", "no_credits", "model_missing", "busy", "provider_down"]);
  assert.equal(await said(silent, {}, { settings: { ai_whole_reply_seconds: 5 } }), "timed_out");
  const t0 = performance.now();
  assert.equal(await said(silent, { timeoutMs: 500 }), "timed_out");
  assert.ok(performance.now() - t0 < 3000, "the model's own wait counts, not the general one");
  assert.equal(await said(works, {}, { cloud: false }), "cloud_off");
  assert.deepEqual(world.asked, []);
});

test("Test connection never reaches inside our own network", async () => {
  for (const base_url of ["https://169.254.169.254/v1", "https://10.0.0.5/v1", "https://127.0.0.1/v1", "https://[::ffff:169.254.169.254]/v1", "https://[::ffff:10.0.0.1]/v1", "https://[2002:7f00:1::]/v1", "https://localhost/v1", "http://8.8.8.8/v1", "https://user:pass@8.8.8.8/v1"]) {
    pool({ [ONE]: works }, []);
    assert.equal((await testAccount({ ...account, base_url })).result, "address_refused", base_url);
    assert.deepEqual(world.asked, []);
  }
});

test("the line keeps its order until an account says no", () => {
  const line = [{ seat: "a", n: 1 }, { seat: "a", n: 2 }, { seat: "b", n: 3 }];
  const no = new Set();
  assert.equal(takeNext(line, no).n, 1);
  no.add("a");
  assert.deepEqual([takeNext(line, no).n, takeNext(line, no).n, takeNext(line, no)], [3, 2, undefined]);
  assert.deepEqual([400, 401, 402, 403, 429, 500].filter((statusCode) => accountSaidNo({ statusCode })), [401, 402, 403]);
});

test("what was sent is refused: the next AI isn't asked", async () => {
  for (const [name, run] of JOBS) for (const status of [400, 413, 422]) {
    pool({ [ONE]: says(status), [TWO]: works }, [seat(ONE, 1), seat(TWO, 2)]);
    await assert.rejects(run(), name);
    assert.deepEqual(world.asked, [ONE], `${name} after ${status}`);
  }
  assert.deepEqual([400, 401, 402, 403, 404, 408, 413, 415, 422, 429, 500, 503].filter((statusCode) => mayMoveOn({ statusCode })), [401, 402, 403, 404, 408, 429, 500, 503]);
  assert.equal(mayMoveOn(new Error("no connection")), true);
});

test("a model that isn't there, or nobody at the address, moves on", async () => {
  for (const [name, run] of JOBS) for (const first of [says(404), async () => { throw new TypeError("fetch failed"); }]) {
    pool({ [ONE]: first, [TWO]: works }, [seat(ONE, 1), seat(TWO, 2)]);
    await run();
    assert.deepEqual(world.asked, [ONE, TWO], name);
  }
});

test("an AI that stopped for its own safety rules is the last one asked, for facts and papers", async () => {
  const stopped = async () => json({ id: "x", created: 1, model: "sample", choices: [{ index: 0, message: { role: "assistant", content: "" }, finish_reason: "content_filter" }] });
  for (const [name, run] of [JOBS[2], JOBS[3]]) {
    pool({ [ONE]: stopped, [TWO]: works }, [seat(ONE, 1), seat(TWO, 2)]);
    await assert.rejects(run(), name);
    assert.deepEqual(world.asked, [ONE], name);
  }
});

test("a picture goes only to models Admin says can see; text goes to all", async () => {
  const seats = [seat(ONE, 1, { reads_images: false }), seat(TWO, 2, { reads_images: true })];
  const read = (content) => readStructured({ job: "papers", system: "s", messages: [{ role: "user", content }], schema: z.object({ ok: z.boolean() }) });
  const picture = [{ type: "text", text: "Read it" }, { type: "file", data: new Uint8Array([1, 2, 3]), mediaType: "image/jpeg" }];
  pool({ [ONE]: works, [TWO]: works }, seats);
  await read(picture);
  assert.deepEqual(world.asked, [TWO]);
  pool({ [ONE]: works, [TWO]: works }, seats);
  await read([{ type: "text", text: "Read it" }]);
  assert.deepEqual(world.asked, [ONE]);
  pool({ [ONE]: works }, seats.slice(0, 1));
  await assert.rejects(read(picture), (e) => e.untouched && e.down);
  assert.deepEqual(world.asked, [], "nobody who can see: the paper waits, nobody guesses");
});

// Chat words first, then a look-up, then a slow start on the next step.
const steps = (firstWords, slowMs) => {
  let n = 0;
  return async (_url, init) => {
    const line = (delta, finish_reason = null) => `data: ${JSON.stringify({ id: "x", created: 1, model: "sample", choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
    const sse = (body) => new Response(body, { headers: { "Content-Type": "text/event-stream" } });
    if (n++ === 0) return sse(`${firstWords ? line({ role: "assistant", content: firstWords }) : ""}${line({ role: "assistant", tool_calls: [{ index: 0, id: "c1", type: "function", function: { name: "look", arguments: "{}" } }] })}${line({}, "tool_calls")}data: [DONE]\n\n`);
    await new Promise((ok, no) => { const t = setTimeout(ok, slowMs); init.signal.addEventListener("abort", () => { clearTimeout(t); no(init.signal.reason); }); });
    return sse(`${line({ role: "assistant", content: SAY })}${line({}, "stop")}data: [DONE]\n\n`);
  };
};
const { tool } = await import("@core/ai");
const looks = async () => { let text = "", model; const tools = { look: tool({ description: "look", inputSchema: z.object({}), execute: async () => "found" }) };
  for await (const e of streamAnswer({ ...ask, tools, signal: new AbortController().signal })) { if (e.type === "step") text = ""; if (e.type === "text") text += e.text; if (e.type === "done") model = e.modelLabel; } return { text, model }; };

test("chat: once words were shown, a slow next step isn't cut; before any words, it is", async () => {
  pool({ [ONE]: steps("Let me look.", 1200), [TWO]: works }, [seat(ONE, 1, { timeout_ms: 500 }), seat(TWO, 2)]);
  assert.equal((await looks()).text, SAY);
  assert.deepEqual(world.asked, [ONE, ONE], "nobody else was asked");
  pool({ [ONE]: steps("", 1200), [TWO]: works }, [seat(ONE, 1, { timeout_ms: 500 }), seat(TWO, 2)]);
  assert.ok((await looks()).model.endsWith(BACKUP_BADGE));
  assert.deepEqual(world.asked, [ONE, ONE, TWO]);
});

test("a service that repeats the key in its refusal: the key is in no log, no error and nothing saved", async () => {
  const KEY = "sk-sample-do-not-show-123456";
  const echo = async (_url, init) => json({ error: { message: `Wrong key ${new Headers(init.headers).get("authorization")}` } }, 401);
  const notAList = async (_url, init) => new Response(`Wrong ${new Headers(init.headers).get("authorization")}`);
  const brokenOff = async (_url, init) => new Response(`data: ${JSON.stringify({ id: "x", created: 1, model: "s", choices: [{ index: 0, delta: { role: "assistant", content: "Some words" }, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ error: { message: `Wrong key ${new Headers(init.headers).get("authorization")}` } })}\n\n`, { headers: { "Content-Type": "text/event-stream" } });
  const lines = [], kept = {};
  for (const k of ["log", "info", "warn", "error"]) { kept[k] = console[k]; console[k] = (...a) => lines.push(a.map((x) => (x instanceof Error ? `${x.message} ${x.stack}` : String(x))).join(" ")); }
  try {
    const { listAccountModels } = await import("@core/ai");
    for (const [name, run] of JOBS) for (const service of name === JOBS[0][0] ? [echo, notAList, brokenOff] : [echo, notAList]) {
      pool({ [ONE]: service }, [seat(ONE, 1, { api_key: KEY })]);
      const e = await run().then(() => null, (x) => x);
      assert.ok(e, `${name} gave no error`);
      lines.push(`${e.message} ${e.stack} ${JSON.stringify(e)} ${String(e.cause)}`, JSON.stringify(world.saved), JSON.stringify(world.rpc));
    }
    pool({ [ONE]: notAList }, []);
    lines.push(JSON.stringify(await listAccountModels(`https://${ONE}/v1`, KEY)), JSON.stringify(await testAccount({ ...account, key: KEY })));
  } finally { Object.assign(console, kept); }
  assert.deepEqual(lines.filter((l) => /sk-sample|do-not-show|Wrong/.test(l)), []);
  assert.ok(lines.some((l) => l.includes("key_refused (401)")), "the short word is kept");
});
