// Unit tests for what a member is told on shared horses, trips and new medicine.   node --test tests/unit/horse-health-not-checked.test.mjs
import { answers } from "./harness/app-modules.mjs";
import { screens, wordsOn } from "./harness/screens.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const NUMBERS = { daysheet_coggins_months: 12, health_certificate_days: 30, health_passport_months: 6, health_paper_last_days: 14, health_rule_stale_days: 180, health_stages_max: 9 };
const bare = (...names) => names.map((n) => `export const ${n}=(p)=>p.children??null;`).join("");
screens({
  "@features/uploads-documents": "export const cogginsAnswer=()=>'none';",
  "@core/policy/live": `export const liveNumbers=async()=>(${JSON.stringify(NUMBERS)}),liveText=async()=>'';`,
  "@core/config/tz": "export const getTz=async()=>'UTC';",
  "@core/ui/badge": bare("Badge"), "@core/ui/icons": bare("Icon"), "@core/ui/button": bare("Button", "ButtonLink"), "@core/ui/page-header": bare("PageHeader"),
  "@core/ui/empty-state": bare("EmptyState"), "@core/ui/error-state": "export const ErrorState=(p)=>p.title;", "@/components/care/fields": bare("Field", "Select", "TextInput"),
  "./keep-ready": bare("KeepReady"), "./ask-form": bare("AskForm"),
  "@/lib/data/care": "export const callName=(h)=>h.name,listHorses=async()=>({rows:[{id:'h',name:'Sample'}],failed:false}),getHorse=async(id)=>({id,name:'Sample'}),getHorses=async(ids)=>ids.map((id)=>({id,name:'Sample'}));",
  "../data/call": "export const ask=async()=>({rows:globalThis.open});", "../data/asks": "export const myAsks=async()=>({rows:[]});",
  "../data/switches": "export const healthSwitches=async()=>({openGroups:true,asks:false});",
  "../data/viewer": "export const viewerOf=async()=>({me:'me',owns:false}),seesHealth=async()=>false;",
  "../data/lists": "export const healthLists=async()=>globalThis.lists;",
  "../data/medicine": "export const onNow=async()=>({rows:[],failed:false});",
  "../domain/stages": "export const isSlot=()=>true,readStages=()=>[{doses:1}];",
  "../services/show-again": "export const showAgain=async()=>{};", "../services/start-course": "export const startCourse=async()=>({ok:true});",
});
const HH = "../../src/features/horse-health";
const { OpenHealth } = await import(`${HH}/components/open-health.tsx`);
const { PapersPage } = await import(`${HH}/components/papers-page.tsx`);
const { tripPapers } = await import(`${HH}/components/trip-papers.tsx`);
const { startMedicineAction } = await import(`${HH}/actions/start-medicine.ts`);
const { STARTING_LISTS } = await import(`${HH}/domain/lists.ts`);
const { listShotRecords } = await import("../../lib/data/shots.ts");

const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const lists = (failed) => { globalThis.lists = { ...STARTING_LISTS, failed }; };
const rows = (...data) => { globalThis.app = { server: answers({ data, error: null }), userId: "me" }; };
const good = { id: "c", animal_id: "h", kind: "coggins", occurred_on: day(-30), expires_on: null, next_due_on: null, title: null, details: { result: "Negative" }, file_paths: null };

test("on somebody else's horse, good until shows on a plain negative Coggins only", async () => {
  const shown = (o) => { globalThis.open = [{ id: "a", kind: "coggins", kind_name: "Coggins", occurred_on: "2026-06-01", next_due_on: null, expires_on: "2036-06-01", result: "Negative", ...o }]; return wordsOn(OpenHealth({ animalId: "h", name: "Sample" })); };
  for (const result of ["Positive", "Waiting on the lab", "Suspect", null]) assert.doesNotMatch(await shown({ result }), /good until/, String(result));
  assert.match(await shown({}), /good until Jun 1, 2027/);
  assert.match(await shown({ kind: "health_certificate", result: null, expires_on: "2026-07-01" }), /good until Jul 1, 2026/);
});
test("the shots page reads the next test date as a Coggins's end date, as at check-in", async () => {
  rows({ ...good, next_due_on: "2026-12-01" }, { ...good, kind: "vaccine", next_due_on: "2026-12-01" });
  assert.deepEqual((await listShotRecords()).rows.map((r) => r.expiresOn), ["2026-12-01", null]);
});
test("when the state rules didn't load, the papers page and a trip say so and never just say good", async () => {
  rows(good, { ...good, id: "v", kind: "health_certificate", occurred_on: day(0), details: {} });
  const page = (to) => wordsOn(PapersPage({ from: "TX", to, on: day(0) })), trip = async () => { const t = await tripPapers(["h"], { on: day(0), from: "TX", to: ["OK"] }); return `${await wordsOn(t.lines("h"))}${await wordsOn(t.rules)}`; };
  lists(true);
  for (const said of [await page("OK"), await trip()]) { assert.match(said, /state rules didn't load/); assert.doesNotMatch(said, /We haven't read/); }
  assert.match(await page("OK"), /Sample +Ask first/);
  assert.doesNotMatch(await page(undefined), /didn't load/);
  lists(false);
  for (const said of [await page("OK"), await trip()]) assert.doesNotMatch(said, /didn't load/);
});
test("a new medicine asks first when the list of clashes didn't load, and saves once told to go ahead", async () => {
  const start = (o = {}) => { const f = new FormData(); for (const [k, v] of Object.entries({ horse: "h", drug: "Sample medicine", ...o })) f.set(k, v); return startMedicineAction(null, f); };
  lists(true);
  const asked = await start();
  assert.deepEqual([asked.ok, asked.ask], [false, true]);
  assert.match(asked.message, /couldn't check for medicines that don't go together/);
  assert.equal((await start({ sure: "1" })).ok, true);
  lists(false);
  assert.equal((await start()).ok, true);
});
test("the new warnings have Spanish", () => {
  const es = JSON.parse(readFileSync(new URL("../../src/core/i18n/es-ui.json", import.meta.url), "utf8"));
  for (const start of ["The temperatures didn't load", "The state rules didn't load", "The medicine list didn't load", "State rules"]) assert.ok(Object.keys(es).some((k) => k.startsWith(start) && es[k] !== k), start);
});
