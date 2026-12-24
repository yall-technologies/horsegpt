import test from "node:test";
import assert from "node:assert/strict";
import { KEEPALIVE_MAX, savingFetch, smallBody } from "../../src/features/app-shell/domain/saving-fetch.ts";

const run = (answer) => {
  const sent = [], steps = [];
  const f = savingFetch(async (u, i) => { sent.push(i); return answer(); }, (s) => steps.push(s));
  return { f, sent, steps };
};
const save = (body) => ({ method: "POST", headers: { "next-action": "abc" }, body });

test("a save is sent to finish after the page is gone, and counted while it is on its way", async () => {
  const r = run(() => "ok");
  assert.equal(await r.f("/x", save("[1]")), "ok");
  assert.equal(r.sent[0].keepalive, true);
  assert.deepEqual(r.steps, [1, -1]);
});

test("a failed save still stops being counted, and the error reaches the screen", async () => {
  const r = run(() => { throw new TypeError("offline"); });
  await assert.rejects(r.f("/x", save("[1]")), /offline/);
  assert.deepEqual(r.steps, [1, -1]);
});

test("everything else goes through untouched", async () => {
  const r = run(() => "ok");
  await r.f("/x");
  await r.f("/x", { method: "POST", body: "{}" });
  assert.deepEqual(r.sent, [undefined, { method: "POST", body: "{}" }]);
  assert.deepEqual(r.steps, []);
});

test("photos and long text are not sent as keepalive, which browsers refuse over 64 KB", async () => {
  const photo = new FormData(); photo.set("f", new Blob(["x"]), "a.jpg");
  const words = new FormData(); words.set("note", "short");
  assert.equal(smallBody(photo), false);
  assert.equal(smallBody(words), true);
  assert.equal(smallBody("é".repeat(KEEPALIVE_MAX / 2)), false);
  const r = run(() => "ok");
  await r.f("/x", save(photo));
  assert.equal(r.sent[0].keepalive, undefined);
});
