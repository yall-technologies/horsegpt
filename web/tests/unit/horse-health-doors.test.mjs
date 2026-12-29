// Unit tests for the server files behind a shared link and a dose.   node --test tests/unit/horse-health-doors.test.mjs
import { answers } from "./harness/app-modules.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_SECRET_KEY = "test-only";
const { signToken, snapshotCsv } = await import("../../lib/care-share.ts");
const { openLink } = await import("../../src/features/horse-health/services/open-link.ts");
const { noteThroughLink } = await import("../../src/features/horse-health/services/note-through-link.ts");
const { linksStillOut } = await import("../../src/features/horse-health/services/links-still-out.ts");
const { linksFor } = await import("../../src/features/horse-health/data/links.ts");
const { linkWorks } = await import("../../src/features/horse-health/domain/link-works.ts");
const { givenLately, onNow } = await import("../../src/features/horse-health/data/medicine.ts");
const { revokeShare } = await import("../../lib/data/care-share.ts");

const WORDS = "Sample words", OWNER = "11111111-1111-4111-8111-111111111111", OTHER = "22222222-2222-4222-8222-222222222222";
const path = `${OWNER}/care-share/1-abc.csv`, token = signToken(path, Math.floor(Date.now() / 1000) + 3600, "test-only"), url = `https://example.test/api/care-share/${token}`;
const csv = snapshotCsv({ title: "Sample report", subtitle: "", made: "", expires: "", sections: ["vet"], files: [] }, [{ key: "vet", label: "Vet", columns: ["Date", "What"], rows: [["2026-01-01", WORDS]] }]);
const say = (o) => new Request(url, { method: "POST", body: new URLSearchParams(o) });
const full = { name: "Dr. Sample", note: "Looks sound" }, empty = { name: "", note: "" };
/** The link's side of the database: what it says about the link, and what comes of a note. */
function link(door, note = { data: true, error: null }) {
  const asked = [];
  globalThis.app = { service: { rpc: async (fn) => { asked.push(fn); return fn === "health_share_open" ? { data: door, error: null } : note; }, storage: { from: () => ({ download: async () => ({ data: new Blob([csv]), error: null }) }) } } };
  return asked;
}
const read = async (res) => { const text = await res.text(); return [res.status, text.includes(WORDS)]; };
const CLOSED = { known: true, open: false }, OPEN = { known: true, open: true, files: [], notes: true };

test("a closed link never shows the report: not when opened, not for a note too short, not for one that didn't send", async () => {
  const opened = link(CLOSED);
  assert.deepEqual(await read(await openLink(new Request(url), token)), [404, false]);
  assert.deepEqual(opened, ["health_share_open"]);
  const asked = link(CLOSED);
  assert.deepEqual(await read(await noteThroughLink(say(empty), token)), [404, false]);
  assert.deepEqual(asked, ["health_share_open"]);
  link(CLOSED, { data: null, error: { message: "timed out" } });
  assert.deepEqual(await read(await noteThroughLink(say(full), token)), [404, false]);
  link(CLOSED, { data: false, error: null });
  assert.deepEqual(await read(await noteThroughLink(say(full), token)), [404, false]);
});
test("a link that works shows the report again with what was typed, and takes a full note", async () => {
  link(OPEN);
  const res = await noteThroughLink(say({ name: "Dr. Sample", note: "" }), token), html = await res.text();
  assert.equal(res.status, 200);
  assert.match(html, /Fill in your name and the note/);
  assert.match(html, /value="Dr. Sample"/);
  const asked = link(OPEN);
  assert.equal((await noteThroughLink(say(full), token)).status, 200);
  assert.deepEqual(asked, ["health_share_note"]);
});

test("a medicine list that didn't load says so, and is never taken for nothing given", async () => {
  globalThis.app = { server: answers({ data: null, error: { code: "08006", message: "connection failure" } }), userId: OWNER };
  assert.deepEqual(await givenLately("h"), { rows: [], failed: true });
  assert.deepEqual(await onNow("h", "2026-12-26"), { rows: [], failed: true });
  globalThis.app = { server: answers({ data: [], error: null }), userId: OWNER };
  assert.deepEqual(await onNow("h", "2026-12-26"), { rows: [], failed: false });
});

test("the horse's owner can end a link somebody else made; one the database doesn't know as theirs stays", async () => {
  const ended = [];
  const sb = (row) => ({ ...answers({ data: row, error: null }), rpc: async (fn, a) => { ended.push([fn, a.p_id]); return { data: null, error: null }; } });
  globalThis.app = { server: sb({ id: "s1" }), userId: OTHER };
  assert.equal(await revokeShare(path), true);
  assert.deepEqual(ended, [["health_share_end", "s1"]]);
  globalThis.app = { server: sb(null), userId: OTHER };
  assert.equal(await revokeShare(path), false);
  assert.equal(ended.length, 1);
});

test("a link I made says ended once I can't see the horse's records, as after a sale", async () => {
  const row = { id: "s1", maker_id: OWNER, path, label: null, files: [], notes_open: false, expires_at: new Date(Date.now() + 3_600_000).toISOString(), revoked_at: null, created_at: "2026-12-26T00:00:00Z", health_share_views: [], health_share_notes: [] };
  for (const [sees, live] of [[true, true], [false, false], [null, true]]) {
    globalThis.app = { server: { ...answers({ data: [row], error: null }), rpc: async () => ({ data: sees, error: null }) }, userId: OWNER };
    assert.deepEqual((await linksFor("h", 10)).rows.map((l) => l.live), [live], String(sees));
  }
  const ended = { ...row, expires_at: "2026-01-01T00:00:00Z" };
  assert.deepEqual([linkWorks(ended, true), linkWorks({ ...row, revoked_at: "2026-12-26T00:00:00Z" }, true)], [false, false]);
});

test("keeping something back says when a link is still out, and says nothing when none is", async () => {
  for (const [count, words] of [[0, /^$/], [2, /still working and may show it/]]) {
    globalThis.app = { server: answers({ count, data: null, error: null }), userId: OWNER };
    assert.match(await linksStillOut("h"), words);
  }
});
