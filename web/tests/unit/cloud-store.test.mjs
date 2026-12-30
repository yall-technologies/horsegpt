import test from "node:test";
import assert from "node:assert/strict";
import { FOLDERS, REPOSITORY, tooOld } from "../../supabase/yalls-backend/functions/cloud-store/folders.ts";
import { handle } from "../../supabase/yalls-backend/functions/cloud-store/handle.ts";
import { StorageSaidNo, storage as realStorage } from "../../supabase/yalls-backend/functions/cloud-store/storage.ts";
import { AUDIENCE } from "../../supabase/yalls-backend/functions/cloud-store/token.ts";

const RSA = { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
const pair = await crypto.subtle.generateKey(RSA, true, ["sign", "verify"]);
const stranger = await crypto.subtle.generateKey(RSA, true, ["sign", "verify"]);
const keys = async () => [{ ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1" }];
const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");

const now = () => Math.floor(Date.now() / 1000);
const workflow = (file) => `${REPOSITORY.name}/.github/workflows/${file}@refs/heads/main`;
const backupJob = () => ({
  iss: "https://token.actions.githubusercontent.com", aud: AUDIENCE, exp: now() + 300, nbf: now() - 5,
  repository_id: REPOSITORY.id, ref: "refs/heads/main", environment: "db-live", job_workflow_ref: workflow("db-backup.yml"),
});
async function pass(claims, { head = { alg: "RS256", kid: "k1" }, key = pair.privateKey } = {}) {
  const text = `${b64(head)}.${b64(claims)}`;
  const signed = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(text));
  return `${text}.${Buffer.from(signed).toString("base64url")}`;
}

const saved = (name) => (([, y, m, d] = /_(\d{4})(\d\d)(\d\d)T/.exec(name) ?? [0, 2026, 12, 26]) => `${y}-${m}-${d}T06:10:00.000Z`)();
const held = (names, at) => names.map((name) => ({ name, size: 1, saved: at ?? saved(name) }));
function shelf(files = {}) {
  const did = [];
  return {
    did,
    list: async (folder) => held(files[folder] ?? []),
    uploadLink: async (path, replace) => { did.push(["up", path, replace]); return `/up/${path}`; },
    downloadLink: async (path) => `/down/${path}`,
    remove: async (paths) => { did.push(["remove", ...paths]); },
  };
}
async function ask(body, token, storage = shelf()) {
  const req = new Request("https://x.test/", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const res = await handle(req, { storage, keys });
  return { status: res.status, body: await res.json(), did: storage.did };
}
const stamp = (day) => `202612${String(day).padStart(2, "0")}T060000Z`;
const whole = (day) => [".dump.enc.part000", ".dump.enc.part001", ".dump.enc.sha256", ".manifest.json", ".manifest.json.sha256"]
  .map((end) => `horsegpt_app_${stamp(day)}${end}`);
const DUMP = whole(1)[0];

test("main's backup job gets links for its own folder only", async () => {
  const good = await pass(backupJob());
  const put = await ask({ op: "put", folder: "nightly", names: [DUMP] }, good);
  assert.deepEqual(put.body, { links: { [DUMP]: `/up/nightly/${DUMP}` } });
  assert.deepEqual(put.did, [["up", `nightly/${DUMP}`, false]]); // never over a saved one
  assert.equal((await ask({ op: "get", folder: "before-changes", names: [DUMP] }, good)).status, 200);
  assert.equal((await ask({ op: "list", folder: "pulls" }, good)).status, 403);
});

test("a pass that isn't exactly main's own job is refused", async () => {
  const wrong = {
    fork: { repository_id: "1" }, branch: { ref: "refs/heads/other" }, pull: { ref: "refs/pull/9/merge" },
    environment: { environment: "data-pulls" }, "no environment": { environment: undefined },
    workflow: { job_workflow_ref: workflow("web-ci.yml") }, "workflow of a branch": { job_workflow_ref: workflow("db-backup.yml").replace("main", "x") },
    "for another service": { aud: "https://github.com/yall-technologies" }, "another issuer": { iss: "https://evil.test" },
    old: { exp: now() - 60 }, early: { nbf: now() + 300 }, "never ends": { exp: undefined },
  };
  for (const [why, change] of Object.entries(wrong)) {
    assert.equal((await ask({ op: "list", folder: "nightly" }, await pass({ ...backupJob(), ...change }))).status, 403, why);
  }
});

test("a pass GitHub didn't sign is refused", async () => {
  const good = await pass(backupJob());
  const [head, , signature] = good.split(".");
  const bad = {
    none: "", "not a pass": "abc", "other key": await pass(backupJob(), { key: stranger.privateKey }),
    "unknown key": await pass(backupJob(), { head: { alg: "RS256", kid: "k2" } }),
    unsigned: `${b64({ alg: "none" })}.${b64(backupJob())}.x`, "other method": await pass(backupJob(), { head: { alg: "HS256", kid: "k1" } }),
    changed: `${head}.${b64({ ...backupJob(), actor: "x" })}.${signature}`, "four parts": `${good}.x`, garbled: `${head}.%%%.${signature}`,
  };
  for (const [why, token] of Object.entries(bad)) {
    assert.equal((await ask({ op: "list", folder: "nightly" }, token)).status, 403, why);
  }
});

test("only our own file names, and no way out of the folder", async () => {
  const good = await pass(backupJob());
  for (const names of [["../pulls/state.tar.gz"], ["a.txt"], [`${DUMP}/x`], [`${DUMP}\n`], [], "x", [1], undefined]) {
    assert.equal((await ask({ op: "put", folder: "nightly", names }, good)).status, 400, JSON.stringify(names));
  }
  for (const folder of ["constructor", "__proto__", "nightly/", undefined]) {
    assert.equal((await ask({ op: "list", folder }, good)).status, 403, String(folder));
  }
  assert.equal((await ask(null, good)).status, 403);
  assert.equal((await ask({ op: "empty", folder: "nightly" }, good)).status, 400);
});

test("a backup is never taken out by name, and trimming keeps at least seven", async () => {
  const good = await pass(backupJob());
  assert.equal((await ask({ op: "remove", folder: "nightly", names: [DUMP] }, good)).status, 400);
  for (const keep of [0, 6, -1, 7.5, "14", undefined]) {
    assert.equal((await ask({ op: "trim", folder: "nightly", keep }, good)).status, 400, String(keep));
  }
  const files = { nightly: [1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap(whole) };
  const cut = await ask({ op: "trim", folder: "nightly", keep: 7 }, good, shelf(files));
  assert.deepEqual(cut.body.removed, [...whole(1), ...whole(2)]);
});

test("half-saved backups don't count, and go only once they are older than the kept ones", () => {
  const half = whole(3).slice(0, 2);
  const late = whole(9).slice(0, 1);
  assert.deepEqual(tooOld(held([...whole(1), ...half, ...whole(4), ...whole(5), ...late]), 2, FOLDERS.nightly), [...whole(1), ...half]);
  assert.deepEqual(tooOld(held([...whole(1), ...half, ...late]), 2, FOLDERS.nightly), []);
});

test("a made-up date in a name, or a busy day, never pushes out real backups", () => {
  const nights = Array.from({ length: 14 }, (_, n) => n + 1);
  const real = held(nights.flatMap(whole));
  const fakes = [21, 22, 23, 24, 25, 26, 27].flatMap((day) => held(whole(day).map((n) => n.replace("202612", "209912")), "2026-12-14T09:00:00.000Z"));
  assert.deepEqual(tooOld([...real, ...fakes], 14, FOLDERS.nightly), []);
  assert.deepEqual(tooOld([...real, ...fakes], 7, FOLDERS.nightly), [1, 2, 3, 4, 5, 6, 7].flatMap(whole));
  const midnight = held(whole(1)).map((f, n) => (n === 0 ? f : { ...f, saved: "2026-12-02T00:01:00.000Z" }));
  assert.deepEqual(tooOld([...midnight, ...held(whole(3))], 2, FOLDERS.nightly), []); // one backup, never half of it
});

test("one busy day of repairs keeps its first copy and its newest two", () => {
  const copy = (hour) => held([".dump.part000", ".dump.sha256"].map((end) => `yalls_backend_20261226T${hour}0000Z${end}`), `2026-12-26T${hour}:05:00.000Z`);
  const busy = ["11", "12", "13", "14", "15"].flatMap(copy);
  const rest = ["12", "13"].flatMap(copy).map((f) => f.name);
  assert.deepEqual(tooOld(busy, 3, FOLDERS["results-before"]), rest);
  assert.deepEqual(tooOld(busy.slice(0, 6), 3, FOLDERS["results-before"]), []);
  assert.deepEqual(tooOld([...busy, ...copy("16").slice(0, 1)], 3, FOLDERS["results-before"]), rest); // one being saved stays
  assert.deepEqual(tooOld(busy, 3, FOLDERS.nightly), []);
});

test("notes of a failed run are only taken locked", async () => {
  const good = await pass(backupJob());
  const note = (end) => ask({ op: "put", folder: "nightly", names: [`horsegpt_app_${stamp(1)}.${end}`] }, good);
  for (const kind of ["errors", "restore_log", "count_diff"]) {
    assert.equal((await note(`${kind}.txt`)).status, 400);
    assert.equal((await note(`${kind}.txt.enc`)).status, 200);
  }
});

test("the storage's own time is read for each file", async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async () => Response.json([{ name: "a", created_at: "2026-12-26T06:10:00Z", metadata: { size: 5 } }]);
  assert.deepEqual(await realStorage("https://x.test", "k", "b").list("nightly"), [{ name: "a", size: 5, saved: "2026-12-26T06:10:00Z" }]);
});

test("the results pull may replace and clear its own file, and nothing else", async () => {
  const job = await pass({ ...backupJob(), environment: "data-pulls", job_workflow_ref: workflow("data-pulls.yml") });
  const names = ["state.tar.gz"];
  assert.deepEqual((await ask({ op: "put", folder: "pulls", names }, job)).did, [["up", "pulls/state.tar.gz", true]]);
  assert.deepEqual((await ask({ op: "remove", folder: "pulls", names }, job)).did, [["remove", "pulls/state.tar.gz"]]);
  assert.equal((await ask({ op: "trim", folder: "pulls", keep: 9 }, job)).status, 400);
  assert.equal((await ask({ op: "list", folder: "nightly" }, job)).status, 403);
});

test("a storage fault is an error, and only POST is answered", async () => {
  const broken = { ...shelf(), list: async () => { throw new Error("storage POST: 500"); } };
  assert.equal((await ask({ op: "list", folder: "nightly" }, await pass(backupJob()), broken)).status, 502);
  assert.equal((await handle(new Request("https://x.test/"), { storage: broken, keys })).status, 405);
  assert.ok(Object.values(FOLDERS).every((f) => f.workflows.length > 0));
});

test("a file that is already there is a no; only a storage that is down is worth another try", async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  const store = realStorage("https://x.test", "k", "b");
  const put = async () => ask({ op: "put", folder: "nightly", names: [DUMP] }, await pass(backupJob()), store);
  globalThis.fetch = async () => Response.json({ error: "Duplicate" }, { status: 400 });
  await assert.rejects(store.uploadLink("nightly/x", false), StorageSaidNo);
  assert.deepEqual((await put()).status, 409);
  for (const status of [429, 500]) {
    globalThis.fetch = async () => new Response("busy", { status });
    assert.equal((await put()).status, 502);
  }
});

test("a results repair keeps its copy in a folder no other job can use", async () => {
  const repair = await pass({ ...backupJob(), environment: "data-pulls", job_workflow_ref: workflow("backend-apply.yml") });
  const copy = (day) => [".dump.part000", ".dump.sha256"].map((end) => `yalls_backend_${stamp(day)}${end}`);
  const full = shelf({ "results-before": [1, 2, 3, 4].flatMap(copy) });
  assert.equal((await ask({ op: "put", folder: "results-before", names: copy(5) }, repair)).status, 200);
  assert.deepEqual((await ask({ op: "trim", folder: "results-before", keep: 3 }, repair, full)).body, { removed: copy(1) });
  assert.equal((await ask({ op: "trim", folder: "results-before", keep: 2 }, repair, full)).status, 400);
  for (const folder of ["nightly", "before-changes", "pulls"]) assert.equal((await ask({ op: "list", folder }, repair)).status, 403);
  assert.equal((await ask({ op: "list", folder: "results-before" }, await pass(backupJob()))).status, 403);
});
