// Horse Health: each answer reaches the screen that needs it.   node --test tests/unit/horse-health-joins.test.mjs
import { answers } from "./harness/app-modules.mjs";
import { screens } from "./harness/screens.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const names = (...all) => all.map((n) => `export const ${n}="${n}";`).join("");
screens({
  react: "const s=globalThis.state={kept:[],at:0};export const cache=(f)=>f;export const useState=(first)=>{const i=s.at++;if(!(i in s.kept))s.kept[i]=first;return [s.kept[i],(n)=>{s.kept[i]=n;}];};",
  "@/components/care/fields": names("Field", "TextInput"), "@core/ui/badge": names("Badge"), "@core/ui/button": names("Button"),
  "../actions/give-dose": "export const giveDoseAction=async()=>({ok:false,ask:true,message:'Too soon.'});", "../actions/tick-dose": "export const tickDoseAction=async()=>null;",
  "./calendar": "export const calendarRangeCached=async()=>({state:'ok',rows:[]});",
  "@core/config/tz": "export const getTz=async()=>'UTC';",
  "@/lib/data/care": "export const callName=(h)=>h.name,listCurrentHorses=async()=>({rows:[{id:'h',name:'Sample'}]});",
  "@/lib/data/medicine": "export const givenDoses=async()=>new Map(),recentGiven=async()=>({rows:globalThis.log});",
  "@/lib/data/inventory": "export const listInventory=async()=>({rows:[]});",
  "../data/numbers": "export const healthNumbers=async()=>({health_refill_doses:2});",
  "../data/plans": "export const readPlans=async()=>({state:'ok',rows:[{id:'p',animalId:'h',drug:'Bute',everyHours:24,eventId:null,notes:null,dose:null,doseUnit:null,route:null,doseCount:1}]});",
  "../domain/courses": "export const coursePart=()=>({});",
  "../data/lists": "import {WITHDRAWALS} from '" + new URL("../../lib/withdrawal.ts", import.meta.url).href + "';export const healthLists=async()=>({kinds:[],withdrawals:WITHDRAWALS});",
  "@/lib/care-kinds": "export const kindOf=()=>({});", "../domain/read-boxes": "export const boxesOf=()=>[],readBoxes=()=>({});",
  "../data/call": "export const send=async()=>({ok:true,id:2});", "../services/show-again": "export const showAgain=async()=>{};",
  "../services/file-privacy": "export const matchFilePrivacy=async()=>globalThis.unsure;",
});
const HH = "../../src/features/horse-health";
const { DoseRow } = await import(`${HH}/components/dose-row.tsx`);
const { planViews } = await import(`${HH}/services/plan-views.ts`);
const { linksStillOut } = await import(`${HH}/services/links-still-out.ts`);
const { fixRecordAction } = await import(`${HH}/actions/fix-record.ts`);
const { deletePlan } = await import("../../lib/data/health.ts");
console.error = () => {};
const ID = "11111111-1111-4111-8111-111111111111", DOWN = { message: "connection failure" };

test("a dose warning goes away when the time changes, so the dose is checked again", async () => {
  let work;
  const draw = () => { globalThis.state.at = 0; return DoseRow({ plan: { id: "p", drug: "Bute" }, dose: { no: 1, label: "Today", status: "open" }, busy: false, run: (f) => { work = f(); }, myName: "Sam" }); };
  const all = (el) => (Array.isArray(el) ? el.flatMap(all) : el?.props ? [el, ...all(el.props.children)] : []);
  const button = (words) => all(draw()).find((e) => e.type === "Button" && e.props.children === words);
  button("Given").props.onClick(); button("Save as given").props.onClick(); await work;
  assert.ok(button("Save this dose too"));
  all(draw()).find((e) => e.props.type === "datetime-local").props.onChange({ target: { value: "2026-12-01T08:00" } });
  assert.deepEqual([Boolean(button("Save this dose too")), Boolean(button("Save as given"))], [false, true]);
});

test("a plan counts a dose logged under the medicine's other name", async () => {
  globalThis.app = { server: answers({ data: [], error: null, count: 0 }), userId: ID };
  globalThis.log = [{ horseId: "h", drug: "Phenylbutazone paste", on: new Date().toISOString().slice(0, 10) }];
  const [plan] = (await planViews("h")).plans;
  assert.equal(plan.clearance.clear, false); assert.ok(plan.clearance.daysLeft > 0);
});

test("a change to a record says everything it has to say", async () => {
  const save = async (unsure, links) => {
    globalThis.unsure = unsure; globalThis.app = { server: answers({ data: null, ...links }), userId: ID };
    const f = new FormData(); for (const [k, v] of Object.entries({ id: ID, horse: ID, date: "2026-12-01", can_hide: "1", only_me: "1" })) f.set(k, v);
    return (await fixRecordAction(null, f)).message;
  };
  assert.equal(await save("", { count: 0, error: null }), "Changed. What it said before is under History.");
  assert.match(await save("Sample words.", { count: 0, error: null }), /Sample words\./);
  assert.match(await save("", { count: null, error: DOWN }), /couldn't check for links/);
});

test("links that couldn't be counted are never none", async () => {
  globalThis.app = { server: answers({ count: null, data: null, error: DOWN }), userId: ID };
  assert.match(await linksStillOut("h"), /couldn't check/);
});

test("a plan is taken back only when a row went, its doses too", async () => {
  const run = async (plan, event) => {
    globalThis.app = { userId: ID, server: { from: (t) => answers(t === "medication_plans" ? plan : event).from() } };
    return (await deletePlan(ID)).ok;
  };
  const gone = { data: [{ calendar_event_id: ID }], error: null }, none = { data: [], error: null };
  assert.deepEqual([await run(gone, { data: [{ id: ID }], error: null }), await run(none, none), await run(gone, none), await run(gone, { data: null, error: DOWN })], [true, false, false, false]);
});
