// The "start it anyway" button belongs to the answers it was asked about.   node --test tests/unit/plan-form-warning.test.mjs
import "./harness/app-modules.mjs";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

// The form runs as it is; the parts it draws with are names only, and React keeps its state in a list.
const js = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const parts = (...names) => js(names.map((n) => `export const ${n}="${n}";`).join(""));
const STUBS = {
  react: js(`const s=globalThis.state={kept:[],at:0};export const useId=()=>"f";export const useTransition=()=>[false,(f)=>{s.work=f();}];
    export const useState=(first)=>{const i=s.at++;if(!(i in s.kept))s.kept[i]=first;return [s.kept[i],(n)=>{s.kept[i]=typeof n==="function"?n(s.kept[i]):n;}];};`),
  "react/jsx-runtime": js(`export const jsx=(type,props)=>({type,props}),jsxs=jsx,Fragment="Fragment";`),
  "@/components/care/fields": parts("Field", "Select", "TextArea", "TextInput"), "@/components/riding/dialog": parts("Note"), "@core/ui/button": parts("Button"),
  "./dose-times": parts("DoseTimes"), "./horse-ticks": parts("HorseTicks"), "./plan-stages": parts("PlanStages"),
  "../actions/start-medicine": js(`export const startMedicineAction=async()=>({ok:false,ask:true,message:"Already on Bute."});`),
};
registerHooks({
  resolve: (name, context, next) => (Object.hasOwn(STUBS, name) ? { url: STUBS[name], shortCircuit: true } : next(name, context)),
  load: (url, context, next) => (url.endsWith(".tsx") ? { format: "module", shortCircuit: true, source: ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), { compilerOptions: { module: "esnext", target: "es2022", jsx: "react-jsx" } }).outputText } : next(url, context)),
});
globalThis.FormData = class { get() { return null; } };
const { PlanForm } = await import("../../src/features/horse-health/components/plan-form.tsx");

const HORSES = [{ id: "a", name: "Dash" }, { id: "b", name: "Scout" }];
function draw() { globalThis.state.at = 0; return PlanForm({ horses: HORSES, defaultHorseId: "a", first: { date: "2026-12-29", time: "07:00" }, medicines: [], stagesMax: 3 }); }
const all = (el) => (Array.isArray(el) ? el.flatMap(all) : el?.props ? [el, ...all(el.props.children)] : []);
const find = (what) => all(draw()).find(what);
const sure = () => Boolean(find((e) => e.props.name === "sure"));
const warning = () => find((e) => e.type === "Note").props.r;
async function send() { draw().props.onSubmit({ preventDefault() {}, currentTarget: {}, nativeEvent: {} }); await globalThis.state.work; }

test("a clash warning goes away when the medicine, a horse or a step changes, so the next start is checked again", async () => {
  const edits = {
    medicine: () => find((e) => e.props.name === "drug").props.onChange({ target: { value: "Banamine" } }),
    horse: () => find((e) => e.type === "HorseTicks").props.onChange(["a", "b"]),
    step: () => find((e) => e.type === "PlanStages").props.onChange([{ dose: "1", doses: "3", every: "24" }]),
  };
  for (const [what, edit] of Object.entries(edits)) {
    globalThis.state.kept = [];
    await send();
    assert.deepEqual([sure(), warning()?.message], [true, "Already on Bute."], what);
    edit();
    assert.deepEqual([sure(), warning()], [false, null], what);
  }
});
