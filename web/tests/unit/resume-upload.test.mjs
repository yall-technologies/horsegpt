// A dropped upload carries on from what arrived; it never starts over and never sends the same piece for nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PIECE_BYTES, UploadError, sendInPieces } from "../../src/core/uploads/pieces.ts";

const MIB = 1024 * 1024;
const END = "https://db.example/storage/v1/upload/resumable";
/** Storage that keeps what arrived. `rule(ask, n)` may throw (no signal) or answer instead. */
function storage(rule = () => undefined) {
  const s = { got: 0, size: 0, bodies: 0, starts: 0, asks: [], n: 0 };
  s.send = async (a) => {
    s.asks.push(a.method); s.n += 1;
    const said = rule(a, s);
    if (said) return { header: () => null, text: "", ...said };
    if (a.method === "POST") { s.starts += 1; s.got = 0; s.size = Number(a.headers["Upload-Length"]); return { status: 201, text: "", header: () => `http://inside/storage/v1/upload/resumable/u${s.starts}` }; }
    assert.ok(a.url.startsWith(`${END}/u`), "always back to our own storage address");
    if (a.method === "PATCH") { assert.equal(Number(a.headers["Upload-Offset"]), s.got); s.got += a.body.size; s.bodies += a.body.size; }
    return { status: 204, text: "", header: () => String(s.got) };
  };
  return s;
}
function job(s, more = {}) {
  let place = more.place ?? null;
  const memory = { get: async () => place, set: async (p) => { place = p; }, clear: async () => { place = null; } };
  const seen = [];
  return { seen, kept: () => place, file: new Blob([new Uint8Array(20 * MIB)]), bucket: "records", path: "me/new.mp4", type: "video/mp4", upsert: false, endpoint: END,
    headers: async () => ({}), send: s.send, memory, pause: async () => {}, patienceMs: 60_000, onProgress: (p, w) => seen.push([p, w]), ...more };
}
const noSignal = () => { throw new Error("no answer"); };

test("the signal drops at 60 percent: the rest is sent once and nothing starts over", async () => {
  const s = storage((a, st) => { if (a.method === "PATCH" && st.got === 2 * PIECE_BYTES) st.out ??= 3; if (st.out > 0) { st.out -= 1; noSignal(); } });
  const j = job(s);
  assert.equal(await sendInPieces(j), "me/new.mp4");
  assert.deepEqual([s.starts, s.bodies, j.kept()], [1, 20 * MIB, null]);
  assert.ok(j.seen.some(([p, w]) => w && p === (2 * PIECE_BYTES) / (20 * MIB)), "it says how much is saved while it waits");
  assert.equal(j.seen.at(-1)[0], 1);
});

test("no signal for too long: it stops, and the next try carries on at the earlier path", async () => {
  let out = false;
  const s = storage(() => { if (out) noSignal(); });
  const first = job({ send: async (a) => { out ||= a.method === "PATCH" && s.got === 2 * PIECE_BYTES; return s.send(a); } });
  await assert.rejects(sendInPieces(first), (e) => e instanceof UploadError && e.trouble === "stopped" && Math.round(e.part * 100) === 60);
  out = false;
  assert.equal(await sendInPieces(job(s, { path: "me/other.mp4", place: first.kept() })), "me/new.mp4");
  assert.deepEqual([s.starts, s.bodies], [1, 20 * MIB]);
});

test("the last answer got lost: the file counts as there", async () => {
  let lost = false;
  const s = storage((a, st) => {
    if (a.method === "PATCH" && st.got === 3 * PIECE_BYTES) { lost = true; noSignal(); }
    if (lost && a.method === "HEAD") return { status: 404 };
    if (lost && a.method === "POST") return { status: 400, text: "The resource already exists" };
  });
  assert.equal(await sendInPieces(job(s)), "me/new.mp4");
});

test("an upload storage no longer has starts fresh; a refusal is said at once", async () => {
  const s = storage((a, st) => (st.n === 1 ? { status: 404 } : undefined));
  assert.equal(await sendInPieces(job(s, { place: { url: `${END}/old`, path: "me/old.mp4" } })), "me/new.mp4");
  for (const [reply, trouble] of [[{ status: 413 }, "too-big"], [{ status: 404, text: "Bucket not found" }, "no-storage"], [{ status: 403 }, "refused"]]) {
    const no = storage(() => reply);
    await assert.rejects(sendInPieces(job(no)), (e) => e.trouble === trouble);
    assert.equal(no.n, 1);
  }
});
