// Unit tests for the records, shots and watch screens and the data under them.   node --test tests/unit/horse-health-screens.test.mjs
import { answers } from "./harness/app-modules.mjs";
import { screens, wordsOn } from "./harness/screens.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const NUMBERS = { daysheet_coggins_months: 12, health_due_coggins_days: 45 };
const bare = (...names) => names.map((n) => `export const ${n}=(p)=>p.children??null;`).join("");
screens({
  "@features/uploads-documents": "export const cogginsAnswer=()=>'none';",
  "@features/uploads-documents/server": "export const signedLinks=async(paths)=>Object.fromEntries(paths.map((p)=>[p,'https://example.test/'+p]));",
  "@core/policy/live": `export const liveNumbers=async()=>(${JSON.stringify(NUMBERS)}),liveText=async()=>'';`,
  "@core/config/tz": "export const getTz=async()=>'UTC';",
  "@core/ui/badge": bare("Badge"), "@core/ui/button": bare("ButtonLink"), "@core/ui/icons": bare("Icon"),
  "@core/ui/error-state": "export const ErrorState=(p)=>p.title+' '+p.body;",
  "@/components/community/action-form": bare("ActionForm"),
  "./record-menu": bare("RecordMenu"), "./record-photos": bare("RecordPhotos"),
  "../actions/end-watch": "export const endWatchAction=()=>{};",
  "../data/watches": "export const openWatches=async()=>globalThis.watches;",
  "@/lib/data/health": "export const listReadingsForHorses=async()=>globalThis.readings;",
});
const HH = "../../src/features/horse-health";
const { RecordList } = await import(`${HH}/components/record-list.tsx`);
const { ShotTable } = await import(`${HH}/components/shot-table.tsx`);
const { WatchList } = await import(`${HH}/components/watch-list.tsx`);
const { papersFor } = await import(`${HH}/data/papers.ts`);
const { recordPhotos } = await import(`${HH}/data/photos.ts`);
const { healthLists } = await import(`${HH}/data/lists.ts`);
const { STARTING_LISTS } = await import(`${HH}/domain/lists.ts`);
const { withEndDate } = await import(`${HH}/domain/papers.ts`);

const today = "2026-12-28", DOWN = { data: null, error: { code: "08006", message: "connection failure" } };
const db = (answer) => { globalThis.app = { server: answers(answer), userId: "me" }; };
const coggins = (id, date, result, o = {}) => ({ id, animalId: "h", area: "health", kind: "coggins", title: "Coggins", date, details: { result }, cost: null, createdAt: date, ...o });
const list = (r) => wordsOn(RecordList({ records: [r], lists: STARTING_LISTS, viewer: { me: "me", owns: true, canEdit: true, addsPhotos: true }, today }));
const table = (records) => wordsOn(ShotTable({ records, due: [], today, kinds: STARTING_LISTS.kinds, numbers: NUMBERS }));

test("good until shows on a plain negative Coggins only", async () => {
  for (const said of ["Positive", "Waiting on the lab", "Suspect", "", undefined]) assert.doesNotMatch(await list(coggins("a", "2026-06-01", said, { expiresOn: "2027-06-01" })), /Good until/, String(said));
  assert.match(await list(coggins("a", "2026-06-01", "Negative", { expiresOn: "2027-06-01" })), /Good until.*Jun 1, 2027/);
  assert.match(await list(coggins("a", "2026-06-01", "Negative", { expiresOn: "2036-06-01" })), /Good until.*Jun 1, 2027/);
  assert.match(await list({ ...coggins("a", "2026-06-01"), kind: "health_certificate", expiresOn: "2026-07-01" }), /Good until.*Jul 1, 2026/);
});
test("the shots table still shows an older positive under a newer waiting test", async () => {
  const said = await table([coggins("b", "2026-12-20", "Waiting on the lab"), coggins("a", "2026-06-01", "Positive")]);
  assert.match(said, /At the lab/);
  assert.match(said, /Positive/);
});
test("the shots table never says OK past the months Admin set, whatever date was typed", async () => {
  const said = await table([coggins("a", "2025-06-01", "Negative", { expiresOn: "2036-06-01" })]);
  assert.match(said, /Overdue/);
  assert.doesNotMatch(said, /OK/);
});
test("a Coggins's next test date is its end date when it has no other, as at check-in", async () => {
  const row = { id: "a", animal_id: "h", kind: "coggins", occurred_on: "2026-06-01", expires_on: null, next_due_on: "2026-12-01", details: { result: "Negative", file_path: "me/scan.jpg" }, file_paths: null };
  db({ data: [row], error: null });
  const paper = (await papersFor(["h"])).byHorse.get("h").coggins;
  assert.equal(withEndDate(paper, NUMBERS).expiresOn, "2026-12-01");
  assert.deepEqual(paper.filePaths, ["me/scan.jpg"]);
});
test("a scanned paper opens from its record", async () => {
  const r = coggins("a", "2026-06-01", "Negative", { filePaths: [] });
  r.details.file_path = "me/scan.pdf";
  assert.deepEqual((await recordPhotos([r])).get("a"), [{ path: "me/scan.pdf", url: "https://example.test/me/scan.pdf", pdf: true }]);
});
test("temperatures or watches that didn't load are never shown as none", async () => {
  const names = new Map([["h", "Sample"]]), watch = { id: "w", animalId: "h", alertId: null, reason: null, startsOn: "2026-12-20", endsOn: "2027-01-02", checksADay: 2 };
  db({ data: [], error: null });
  const shown = (state, rows, readings) => { globalThis.watches = { state, rows }; globalThis.readings = readings; return wordsOn(WatchList({ names })); };
  const failed = await shown("ok", [watch], { byHorse: new Map([["h", []]]), failed: true });
  assert.match(failed, /didn't load/);
  assert.doesNotMatch(failed, /No temperature written down/);
  assert.match(await shown("ok", [watch], { byHorse: new Map(), failed: false }), /didn't load/);
  assert.match(await shown("error", [], { byHorse: new Map(), failed: false }), /didn't load/);
  assert.match(await shown("ok", [watch], { byHorse: new Map([["h", []]]), failed: false }), /No temperature written down/);
  assert.equal(await shown("ok", [], { byHorse: new Map(), failed: false }), "");
});
test("lists that didn't load say so", async () => {
  db(DOWN);
  assert.equal((await healthLists()).failed, true);
  db({ data: [], error: null });
  assert.equal((await healthLists()).failed, false);
});
