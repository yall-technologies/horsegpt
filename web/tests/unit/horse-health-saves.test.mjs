// What a health screen says after a save has to match what was saved.   node --test tests/unit/horse-health-saves.test.mjs
import "./harness/app-modules.mjs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";

const FILES = "data:text/javascript,export const addHorseFiles=async()=>globalThis.app.filed;";
registerHooks({ resolve: (name, context, next) => (name === "@/app/(app)/horses/actions" ? { url: FILES, shortCircuit: true } : next(name, context)) });
const { addPhotosAction } = await import("../../src/features/horse-health/actions/add-photos.ts");
const { removePlanAction } = await import("../../src/features/horse-health/actions/remove-plan.ts");
const { matchFilePrivacy } = await import("../../src/features/horse-health/services/file-privacy.ts");
console.error = () => {};

const ID = "11111111-1111-4111-8111-111111111111", DOWN = { message: "connection failure" };
/** A database that answers by "table:what was done to it" and keeps each function call. */
function database(said, filed) {
  const calls = [];
  const from = (table) => {
    let did = "select";
    const chain = new Proxy(() => {}, { get: (_, key) => {
      if (key === "then") return (done) => { calls.push(`${table}:${did}`); done({ data: null, error: null, ...said[`${table}:${did}`] }); };
      return () => { if (key === "delete" || key === "update") did = key; return chain; };
    } });
    return chain;
  };
  globalThis.app = { userId: ID, filed, server: { from, rpc: async (fn, args) => { calls.push([fn, args]); return { data: 2, error: null }; } } };
  return calls;
}
const fixes = (calls) => calls.filter((c) => c[0] === "care_record_fix").map((c) => c[1]);

test("photos: a record that didn't load is left alone", async () => {
  for (const answer of [{ error: DOWN }, { data: null }]) {
    const calls = database({ "care_records:select": answer }, { paths: ["new.jpg"] });
    assert.equal((await addPhotosAction(ID, ID, "Wound", [{}])).ok, false);
    assert.deepEqual(fixes(calls), []);
  }
});
test("photos: the older ones stay, and the save names the version it read", async () => {
  const calls = database({ "care_records:select": { data: { file_paths: ["old.jpg"], version: 7, only_me: false } } }, { paths: ["new.jpg"] });
  assert.equal((await addPhotosAction(ID, ID, "Wound", [{}])).ok, true);
  const [fix] = fixes(calls);
  assert.deepEqual([fix.p.file_paths, fix.p_version], [["old.jpg", "new.jpg"], 7]);
});

test("a plan is removed only when the database says a row went", async () => {
  const calls = database({ "medication_plans:select": { data: { calendar_event_id: ID } }, "medication_plans:delete": { data: [] } });
  assert.equal((await removePlanAction(ID, ID)).ok, false);
  assert.equal(calls.includes("calendar_events:delete"), false);
});
test("doses still on the calendar are never said to be gone", async () => {
  const plan = { "medication_plans:select": { data: { calendar_event_id: ID } }, "medication_plans:delete": { data: [{ calendar_event_id: ID }] } };
  for (const answer of [{ error: DOWN }, { data: [] }]) {
    database({ ...plan, "calendar_events:delete": answer });
    const r = await removePlanAction(ID, ID);
    assert.equal(r.ok, false); assert.match(r.message, /still on the calendar/);
  }
  database({ ...plan, "calendar_events:delete": { data: [{ id: ID }] } });
  assert.equal((await removePlanAction(ID, ID)).ok, true);
});

test("the photo step answers whether it finished", async () => {
  const record = { data: { file_paths: ["a.jpg"], only_me: true, version: 1 } }, row = { data: [{ file_path: "a.jpg" }] };
  for (const [read, wrote, finished] of [[record, row, true], [{ error: DOWN }, row, false], [record, { error: DOWN }, false], [record, { data: [] }, false]]) {
    database({ "care_records:select": read, "uploads:update": wrote });
    assert.equal((await matchFilePrivacy(ID)) === "", finished);
  }
});
