// Admin says which AI may do each kind of job, and cloud AI starts off (change file 20261226155500). Every kind of job is
// run through the app's own code three ways: cloud off, nothing reachable, cloud on. The world around it is pretend.
import { test } from "node:test";
import assert from "node:assert/strict";
import "../fixtures/app-code.mjs";
import { setWorld, world } from "../fixtures/ai-world.mjs";

const { z } = await import("zod");
const { answer, streamAnswer, extractJson, readStructured, webSearch, aiReady, noAiNow } = await import("@core/ai");
const { runVision } = await import("@/lib/vision/run");
const { placesIn } = await import("@core/ai/pool/job-places");
const { drainReadQueue } = await import("@features/uploads-documents/services/read-queue");
const { readFlyer } = await import("@features/uploads-documents/services/read-flyer");

const ask = { system: "s", messages: [{ role: "user", content: "Sample question" }], tools: {} };
const streamed = async () => { let text = ""; for await (const e of streamAnswer({ ...ask, job: "chat", signal: new AbortController().signal })) if (e.type === "text") text += e.text; return text; };
const read = (job) => readStructured({ job, system: "s", messages: ask.messages, schema: z.object({ ok: z.boolean() }) });
// Every job that asks an AI, with the setting that rules it and what the AI has to say for it to work.
const JOBS = [
  ["chat, whole answer", "chat", () => answer({ ...ask, job: "chat" })],
  ["chat, as it is written", "chat", streamed],
  ["ad writer", "ads", () => answer({ ...ask, job: "ads" })],
  ["learning facts", "facts", () => extractJson({ job: "facts", system: "s", prompt: "p", parse: JSON.parse })],
  ["reading papers", "papers", () => read("papers")],
  ["photo looks", "photos", () => read("photos")],
];
const SAY = '{"ok":true}';
const refusal = async (run) => { try { await run(); } catch (e) { return e; } throw new Error("it answered"); };

test("each choice in Admin gives its places in order; cloud never while the switch is off; an unknown word allows nothing", () => {
  assert.deepEqual(["off", "own", "own_first", "cloud_first", "cloud", "typo"].map((c) => placesIn(c, true).join()), ["", "own", "own,cloud", "cloud,own", "cloud", ""]);
  assert.deepEqual(["off", "own", "own_first", "cloud_first", "cloud"].map((c) => placesIn(c, false).join()), ["", "own", "own", "own", ""]);
});

for (const [name, job, run] of JOBS) {
  test(`${name}: with cloud off and no computer of ours, nobody is asked`, async () => {
    setWorld({ say: SAY });
    assert.equal(noAiNow(await refusal(run)), true);
    assert.deepEqual(world.asked, []);
  });
  test(`${name}: with cloud off, our own computer answers and cloud is never asked`, async () => {
    setWorld({ say: SAY, own: true });
    await run();
    assert.deepEqual([...new Set(world.asked)], ["own"]);
  });
  test(`${name}: with cloud off and our own computer unreachable, cloud is still never asked`, async () => {
    setWorld({ say: SAY, own: true, ownAnswers: false });
    await refusal(run);
    assert.deepEqual([...new Set(world.asked)], ["own"]);
  });
  test(`${name}: with cloud on, ours goes first and cloud steps in when ours can't be reached`, async () => {
    setWorld({ say: SAY, cloud: true, own: true });
    await run();
    assert.deepEqual([...new Set(world.asked)], ["own"]);
    setWorld({ say: SAY, cloud: true, own: true, ownAnswers: false });
    await run();
    assert.deepEqual([...new Set(world.asked)], ["own", "cloud"]);
  });
  test(`${name}: with cloud on, its own setting still rules`, async () => {
    setWorld({ say: SAY, cloud: true, settings: { [`ai_use_${job}`]: "own" } });
    assert.equal(noAiNow(await refusal(run)), true);
    assert.deepEqual(world.asked, []);
    setWorld({ say: SAY, cloud: true, own: true, settings: { [`ai_use_${job}`]: "cloud_first" } });
    await run();
    assert.deepEqual([...new Set(world.asked)], ["cloud"]);
    setWorld({ say: SAY, cloud: true, own: true, settings: { [`ai_use_${job}`]: "off" } });
    assert.equal(noAiNow(await refusal(run)), true);
    assert.deepEqual(world.asked, []);
  });
}

test("web search asks the cloud service only when cloud is on and allowed; Wikipedia always", async () => {
  for (const [how, cloud] of [[{}, false], [{ own: true }, false], [{ cloud: true }, true], [{ cloud: true, settings: { ai_use_search: "own" } }, false]]) {
    setWorld(how);
    await webSearch("sample horse");
    assert.equal(world.asked.includes("cloud search"), cloud, JSON.stringify(how));
    assert.ok(world.asked.includes("wikipedia"));
  }
});

test("a photo look and a flyer say plainly that no AI is there", async () => {
  setWorld();
  const look = await runVision({ kind: "ride", images: [{ data: new Uint8Array([1]), label: "one" }], context: "c" });
  assert.deepEqual(look, { ok: false, error: "HorseGPT's AI isn't available right now." });
  assert.equal((await readFlyer({ name: "flyer.jpg", type: "image/jpeg" }, new Uint8Array([1]), "me")).noAi, true);
  assert.deepEqual(world.asked, []);
});

test("asking whether an AI is there asks no AI", async () => {
  setWorld(); assert.equal(await aiReady("vision", "papers"), false);
  setWorld({ own: true }); assert.equal(await aiReady("vision", "papers"), true);
  setWorld({ cloud: true }); assert.equal(await aiReady("vision", "papers"), true);
  assert.deepEqual(world.asked, []);
});

const paper = (n, mime_type = "text/csv") => ({ job_id: `job-${n}`, upload_id: `up-${n}`, file_path: `me/${n}/paper.csv`, mime_type, size_bytes: 12 });
const kept = () => world.rpc.filter(([name]) => /^extraction_(?!claim)/.test(name)).map(([name, body]) => `${name} ${body.p_job}`);

test("papers wait, one and all, when no AI is allowed: no try used, no file opened, a video is still filed", async () => {
  setWorld({ jobs: [paper(1), paper(2, "video/mp4"), paper(3)] });
  assert.deepEqual(await drainReadQueue(), { read: 1, failed: 0, waiting: 2 });
  assert.deepEqual(kept(), ["extraction_wait job-1", "extraction_complete job-2", "extraction_wait job-3"]);
  assert.deepEqual(world.asked, []);
});

test("papers wait when our own computer can't be reached or an account is turned away, and the rest of the run asks no more", async () => {
  for (const how of [{ own: true, ownAnswers: false }, { cloud: true, cloudAnswers: false }, { cloud: true, cloudAnswers: "refused" }]) {
    setWorld({ ...how, jobs: [paper(1), paper(2)] });
    assert.deepEqual(await drainReadQueue(), { read: 0, failed: 0, waiting: 2 });
    assert.deepEqual(kept(), ["extraction_wait job-1", "extraction_wait job-2"]);
  }
});

test("a paper an AI looked at and couldn't make sense of still uses a try", async () => {
  setWorld({ own: true, say: "no idea", jobs: [paper(1)] });
  assert.deepEqual(await drainReadQueue(), { read: 0, failed: 1, waiting: 0 });
  assert.deepEqual(kept(), ["extraction_fail job-1"]);
});

test("a long paper read in parts waits when nobody was there, and uses a try when an AI answered and no part made sense", async () => {
  const long = { ...paper(1), mime_type: "application/pdf", file_path: "me/1/paper.pdf" };
  // One page of plain printed words, long enough to be read in parts.
  const file = `%PDF-1.4\n1 0 obj<</Type /Page >>endobj\n2 0 obj<<>>stream\nBT ${"(Sample placing row) Tj T*\n".repeat(3000)}ET\nendstream\nendobj`;
  setWorld({ own: true, ownAnswers: false, file, jobs: [long] });
  await drainReadQueue();
  assert.ok(world.asked.length > 1, "it was read in parts");
  assert.deepEqual(kept(), ["extraction_wait job-1"]);
  setWorld({ own: true, say: "no idea", file, jobs: [long] });
  await drainReadQueue();
  assert.deepEqual(kept(), ["extraction_fail job-1"]);
});

test("a missing setting stops the run before any paper is taken", async () => {
  setWorld({ jobs: [paper(1)] });
  delete world.settings.ai_use_papers;
  await assert.rejects(drainReadQueue());
  assert.equal(world.jobs.length, 1);
});
