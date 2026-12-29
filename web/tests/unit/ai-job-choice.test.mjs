// Admin says which AI may do each kind of job, and cloud AI starts off (change file 20261226155500). Every kind of job is
// run through the app's own code three ways: cloud off, nothing reachable, cloud on. The world around it is pretend.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../fixtures/app-code.mjs";
import { cutUp, PHOTO, scanned } from "../fixtures/papers.mjs";
import { setWorld, world } from "../fixtures/ai-world.mjs";

const { z } = await import("zod");
const { answer, streamAnswer, extractJson, readStructured, webSearch, aiReady, noAiNow, answerRoute, isOwnHost, isOwnModel } = await import("@core/ai");
const { runVision } = await import("@/lib/vision/run");
const { placesIn } = await import("@core/ai/pool/job-places");
const { drainReadQueue } = await import("@features/uploads-documents/services/read-queue");
const { giveBack } = await import("@core/policy/give-back");
const { backInLine } = await import("@features/uploads-documents/services/back-in-line");
const { batchOf } = await import("@features/uploads-documents/domain/uploads-data-shared");
const { parseAiAccount } = await import("@features/admin-support/domain/parse-ai-account");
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
    assert.equal(noAiNow(await refusal(run)), true);
    assert.deepEqual(world.asked, []);
    setWorld({ say: SAY, own: true, ownAnswers: "gone" });
    assert.equal(noAiNow(await refusal(run)), true);
    assert.deepEqual([...new Set(world.asked)], ["own"]);
  });
  test(`${name}: with cloud on, ours goes first and cloud steps in when ours can't be reached`, async () => {
    setWorld({ say: SAY, cloud: true, own: true });
    await run();
    assert.deepEqual([...new Set(world.asked)], ["own"]);
    setWorld({ say: SAY, cloud: true, own: true, ownAnswers: "gone" });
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
  for (const how of [{ own: true, ownAnswers: false }, { own: true, ownAnswers: "gone" }, { cloud: true, cloudAnswers: false }, { cloud: true, cloudAnswers: "refused" }]) {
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
  setWorld({ own: true, ownAnswers: "gone", file, jobs: [long] });
  await drainReadQueue();
  assert.ok(world.asked.length > 1, "it was read in parts");
  assert.deepEqual(kept(), ["extraction_wait job-1"]);
  setWorld({ own: true, say: "no idea", file, jobs: [long] });
  await drainReadQueue();
  assert.deepEqual(kept(), ["extraction_fail job-1"]);
});

// A Coggins and a flyer handed over while no AI was there are filed by the same line, by themselves.
const COGGINS = { job: { ...paper(1, "image/jpeg"), file_path: "me/1/coggins.jpg" }, upload: { file_as: "coggins", file_tz: "America/Chicago", owner_id: "me", file_name: "coggins.jpg", horse: { name: "SAMPLE DASH", barn_name: null } },
  say: JSON.stringify({ is_coggins: true, horse_name: "Sample Dash", test_date: "2026-11-02", expires_on: "", result: "Negative", lab: "", accession_no: "", vet_name: "", notes: "" }) };
const FLYER = { job: { ...paper(1, "image/jpeg"), file_path: "me/1/flyer.jpg" }, upload: { ...COGGINS.upload, file_as: "event_flyer", file_name: "flyer.jpg", horse: null },
  say: JSON.stringify({ is_event_flyer: true, name: "Sample Bash", kind: "show", starts_on: "2027-04-17", ends_on: null, venue: null, city: null, state: null, entries_close: null, payment_link: null, contact: null, about: null, stall_price: null, rv_price: null, classes: [] }) };
const filed = () => world.rpc.filter(([name]) => name.startsWith("paper_"));

for (const [what, sample, files] of [["Coggins", COGGINS, "paper_file_coggins"], ["flyer", FLYER, "paper_file_event"]]) {
  test(`a ${what} to be filed waits with its tries while no AI is there, and is filed when one is back`, async () => {
    for (const how of [{}, { own: true, ownAnswers: false }, { own: true, ownAnswers: "gone" }]) {
      setWorld({ ...how, file: PHOTO, upload: sample.upload, jobs: [sample.job] });
      assert.deepEqual(await drainReadQueue(), { read: 0, failed: 0, waiting: 1 });
      assert.deepEqual([kept(), filed()], [["extraction_wait job-1"], []]);
    }
    setWorld({ own: true, say: sample.say, file: PHOTO, upload: sample.upload, jobs: [sample.job] });
    assert.deepEqual(await drainReadQueue(), { read: 1, failed: 0, waiting: 0 });
    assert.deepEqual([kept(), filed().map(([name]) => name)], [[], [files]]);
    assert.deepEqual(world.stored, what === "flyer" ? ["photos/me/1/flyer.jpg"] : [], "a flyer's photo also goes where the event shows it, a Coggins stays private");
  });
  test(`a ${what} an AI can't make sense of uses a try, and the member is told only after the last one`, async () => {
    for (const [failsAs, told] of [["queued", []], ["failed", ["paper_send_back"]]]) {
      setWorld({ own: true, say: "no idea", failsAs, file: PHOTO, upload: sample.upload, jobs: [sample.job] });
      assert.deepEqual(await drainReadQueue(), { read: 0, failed: 1, waiting: 0 });
      assert.deepEqual([kept(), filed().map(([name]) => name)], [["extraction_fail job-1"], told]);
    }
  });
}

test("a paper whose last read ran out of time ends with a notice that offers one more try or a new photo, whether an AI is there or not", async () => {
  const TITLES = { coggins: "Your Coggins paper couldn't be filed", event_flyer: "Your event flyer couldn't be filed", null: "Your paper couldn't be read" };
  for (const how of [{}, { own: true }, { own: true, ownThere: true, ownAnswers: "dropped", jobs: [paper(1)] }]) {
    for (const file_as of ["coggins", "event_flyer", null]) {
      setWorld({ ...how, jobs: [...(how.jobs ?? [])], untold: [{ job_id: "late-1", file_as, timed_out: true }] });
      await drainReadQueue();
      const [[name, said], ...more] = filed();
      assert.deepEqual([name, said.p_job, said.p_title, more], ["paper_send_back", "late-1", TITLES[file_as], []]);
      assert.match(said.p_why, /took too long.*tried once more.*photo/);
      assert.ok(said.p_why.length <= 300, "the database keeps 300 letters");
    }
  }
});

test("a paper to be filed says it is being read while it is, and offers one more try only once every try is used up", () => {
  const long = new Date(Date.now() - 3 * 3_600_000).toISOString();
  const page = (status, file_as = "coggins") => batchOf("b", [{ id: "u", file_name: "a.jpg", mime_type: "image/jpeg", kind: "coggins", status, animal_id: "h", created_at: long, batch_id: "b" }], [{ id: "u", note: null, review: null, member_status: null, file_as }]);
  assert.deepEqual(["reading", "queued", "failed", "needs_retake"].map((s) => [page(s).status, page(s).tries_over]), [["reading", false], ["waiting", false], ["failed", true], ["failed", false]]);
});

test("a Coggins with no date on it is sent back, with nothing filed", async () => {
  setWorld({ own: true, say: COGGINS.say.replace("2026-11-02", ""), file: PHOTO, upload: COGGINS.upload, jobs: [COGGINS.job] });
  await drainReadQueue();
  assert.deepEqual([kept(), filed().map(([name]) => name)], [[], ["paper_send_back"]]);
});

const PDF = (sample) => ({ job: { ...sample.job, mime_type: "application/pdf", file_path: "me/1/paper.pdf" }, upload: { ...sample.upload, file_name: "paper.pdf" } });
const picturesSent = () => (world.sent.join().match(/data:image\/jpeg;base64,/g) ?? []).length;
for (const [what, sample, files] of [["Coggins", COGGINS, "paper_file_coggins"], ["flyer", FLYER, "paper_file_event"]]) {
  test(`a scanned PDF of a ${what}, with no words in it, is shown to the AI as a picture and filed`, async () => {
    const { job, upload } = PDF(sample);
    setWorld({ own: true, say: sample.say, file: await scanned(1), upload, jobs: [job] });
    assert.deepEqual(await drainReadQueue(), { read: 1, failed: 0, waiting: 0 });
    assert.deepEqual([filed().map(([name]) => name), picturesSent()], [[files], 1]);
    assert.doesNotMatch(world.sent.join(), /application\/pdf/, "our models refuse a PDF file");
  });
}

test("two scanned pages can be two horses' papers, so a negative isn't marked; a positive still warns", async () => {
  const { job, upload } = PDF(COGGINS);
  for (const [say, result] of [[COGGINS.say, undefined], [COGGINS.say.replace("Negative", "Positive"), "positive"]]) {
    setWorld({ own: true, say, file: await scanned(2), upload, jobs: [job] });
    await drainReadQueue();
    assert.equal(picturesSent(), 2);
    assert.equal(filed()[0][1].p_details.result, result);
  }
});

test("a Coggins that won't open is sent back for a new photo at once, and no AI is asked", async () => {
  const { job, upload } = PDF(COGGINS);
  for (const how of [{ file: "not a pdf", upload, jobs: [job] }, { file: await cutUp(), upload, jobs: [job] }, { file: "not a photo", upload: COGGINS.upload, jobs: [COGGINS.job] }]) {
    setWorld({ own: true, say: COGGINS.say, ...how });
    await drainReadQueue();
    assert.deepEqual([filed().map(([name]) => name), world.asked], [["paper_send_back"], []]);
    assert.match(filed()[0][1].p_why, /won't open.*photo/);
  }
});

test("a paper that isn't a Coggins, or isn't a flyer, is read as what it is in the same turn, and the member is told", async () => {
  const BILL = JSON.stringify({ document_kind: "show_record", document_title: "Sample bill", readable: true });
  for (const [sample, asked, no] of [[COGGINS, /Read this Coggins test/, '"is_coggins":false'], [FLYER, /This is an event flyer/, '"is_event_flyer":false']]) {
    const say = (body) => (asked.test(body) ? sample.say.replace(/"is_[a-z_]+":true/, no) : BILL);
    setWorld({ own: true, say, file: PHOTO, upload: sample.upload, jobs: [sample.job] });
    assert.deepEqual(await drainReadQueue(), { read: 1, failed: 0, waiting: 0 });
    assert.deepEqual([filed().map(([name]) => name), kept()], [["paper_other_kind"], ["extraction_complete job-1"]]);
    assert.equal(world.rpc.find(([name]) => name === "extraction_complete")[1].p_result.kind, "show_record");
  }
});

test("a missing setting stops the run before any paper is taken", async () => {
  setWorld({ jobs: [paper(1)] });
  delete world.settings.ai_use_papers;
  await assert.rejects(drainReadQueue());
  assert.equal(world.jobs.length, 1);
});

// ---- Only what Admin named counts as ours (settings ai_own_hosts, ai_own_models).
const LISTED = "ollama.com, api.openai.com, 1.1.1.1, ai.example.com, example.com";
test("an address counts as ours only when it is plainly a computer Admin named; a known AI company never does", () => {
  for (const yes of ["https://ai.example.com/v1", "https://AI.example.com:8443/v1", "https://ai.example.com./v1"]) assert.equal(isOwnHost(yes, LISTED), true, yes);
  for (const no of ["https://ollama.com/v1", "https://ollama.com./v1", "https://api.ollama.com", "https://ollama.com?x", "https://ollama.com#x", "https://ollama%2ecom/v1", "https://ollama.com\\v1",
    "https://api.openai.com/v1", "https://other.example.com/v1", "http://ai.example.com/v1", "https://ai.example.com@ollama.com/v1", "nonsense", ""]) assert.equal(isOwnHost(no, LISTED), false, no);
  assert.equal(isOwnHost("https://ai.example.com/v1", ""), false);
});

test("a model counts as ours only when Admin named it, and never one Ollama passes on to its cloud", () => {
  const named = "gemma4:31b, big:120b-cloud, big:cloud";
  assert.equal(isOwnModel("Gemma4:31b", named), true);
  for (const no of ["gemma4", "other:7b", "big:120b-cloud", "big:cloud"]) assert.equal(isOwnModel(no, named), false, no);
});

test("with cloud off, an account marked as ours is never asked when its address or model isn't one Admin named", async () => {
  for (const how of [{ ownModel: "big:120b-cloud", settings: { ai_own_models: "big:120b-cloud" } }, { ownModel: "not-named" }, { settings: { ai_own_hosts: "ai.example.com" } },
    { ownAddress: "https://ollama.com./v1", settings: { ai_own_hosts: "ollama.com" } }]) {
    setWorld({ say: SAY, own: true, ...how });
    assert.equal(noAiNow(await refusal(JOBS[0][2])), true, JSON.stringify(how));
    assert.equal(await aiReady("vision", "papers"), false);
    assert.deepEqual(world.asked, [], JSON.stringify(how));
  }
});

test("the Admin form refuses a cloud address as our own computer, however it is written", () => {
  const form = (base_url) => parseAiAccount((k) => ({ label: "Sample", base_url, share: "100", key: "sample-key-1", enabled: "true", runs_on: "own" })[k] ?? null);
  for (const url of ["https://ollama.com/v1", "https://ollama.com./v1", "https://ollama.com?x", "https://api.openai.com/v1"]) assert.ok("error" in form(url), url);
  assert.equal(form("https://ai.example.com/v1").runs_on, "own");
});

test("a paper that was sent and dropped keeps its give-up clock and leaves the papers behind it in line", async () => {
  for (const ownAnswers of ["dropped", 502, 503]) {
    setWorld({ own: true, ownThere: true, ownAnswers, jobs: [paper(1), paper(2)] });
    assert.deepEqual(await drainReadQueue(), { read: 0, failed: 0, waiting: 0, aiDown: true }, String(ownAnswers));
    assert.deepEqual(kept(), ["extraction_put_back job-1"]);
    assert.equal(world.jobs.length, 1, "the next paper was taken out of line");
  }
});

test("the check before an ad asks about the same models the ad writer uses", async () => {
  const ad = { messages: [{ role: "user", content: "Write the ad from these facts.\nSample" }] };
  const route = await answerRoute(ad);
  assert.notEqual(route, "fast");
  setWorld({ own: true, say: "Sample ad", presets: [route] });
  assert.equal(await aiReady(route, "ads"), true);
  await answer({ ...ask, ...ad, job: "ads", route });
  assert.deepEqual(world.asked, ["own"]);
  const code = readFileSync(new URL("../../app/(app)/market/actions.ts", import.meta.url), "utf8");
  assert.match(code, /aiReaderStop\("ads", route\)/);
  assert.match(code, /answer\(\{ \.\.\.ask, job: "ads", route,/);
});

test("when no AI was there, what was counted is given back, and only then", async () => {
  setWorld();
  await giveBack("me", "question");
  assert.deepEqual(world.rpc.at(-1), ["ai_use_give_back", { p_user: "me", p_what: "question" }]);
  const code = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
  assert.equal(code("src/features/chat-ai/services/chat-route.ts").match(/await uncount\(e\);/g)?.length, 2);
  for (const f of ["app/(app)/health/coggins/actions.ts", "app/(app)/market/actions.ts", "app/api/events/flyer/route.ts"]) assert.match(code(f), /if \(noAi(?:Now\(e\))?\) await giveBack\([\w.]+, "reader"\)/, f);
  for (const [, , run] of JOBS.slice(0, 2)) {
    setWorld({ own: true, ownThere: true, ownAnswers: 500 });
    assert.equal(noAiNow(await refusal(run)), false, "an AI that was asked and failed still counts");
  }
});

test("a file is said to be in line only as far as the database says so", async () => {
  setWorld({ inLine: 2 });
  assert.equal(await backInLine("me", ["a", "b"]), 2);
  assert.deepEqual(world.rpc.at(-1), ["upload_read_again", { p_owner: "me", p_ids: ["a", "b"] }]);
  for (const f of ["upload-put", "uploads-route"]) assert.match(readFileSync(new URL(`../../src/features/uploads-documents/services/${f}.ts`, import.meta.url), "utf8"), /await backInLine\(/, f);
});
