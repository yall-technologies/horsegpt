// Member-made apps: building, checking, filling in, totals, downloads, and what the AI's draft is allowed to hold.
import { test } from "node:test";
import assert from "node:assert/strict";
import { blocksFrom, movePart, newPart, partsFrom, removePart } from "../../src/features/app-store/domain/made-draft-model.ts";
import { blocksSchema, headSchema, keyFrom } from "../../src/features/app-store/domain/blocks.ts";
import { problemsOf } from "../../src/features/app-store/domain/made-problems.ts";
import { STARTERS } from "../../src/features/app-store/domain/made-starters.ts";
import { entryFrom, forChanging, rawFrom } from "../../src/features/app-store/domain/made-entry.ts";
import { totalText } from "../../src/features/app-store/domain/made-totals.ts";
import { entriesCsv } from "../../src/features/app-store/domain/made-csv.ts";
import { draftFrom, draftPromptVars } from "../../src/features/app-store/domain/made-ai.ts";
import { madeState } from "../../src/features/app-store/domain/made-words.ts";

test("every ready-made start is whole, and survives being opened in the builder", () => {
  for (const s of STARTERS) {
    assert.ok(headSchema.safeParse(s.head).success, s.id);
    assert.ok(blocksSchema.safeParse(s.blocks).success, s.id);
    assert.deepEqual(blocksFrom(partsFrom(s.blocks)), s.blocks, s.id);
    assert.equal(problemsOf(s.head, partsFrom(s.blocks)).any, false, s.id);
  }
});
test("a total follows its box when it is renamed, and asks again when the box goes", () => {
  let parts = [{ ...newPart("field", []), label: "Bales", kind: "number" }];
  parts = [...parts, { ...newPart("total", parts), label: "All" }];
  assert.deepEqual(blocksFrom(parts)[1], { type: "total", label: "All", how: "sum", field: "bales" });
  const left = removePart(parts, parts[0].id);
  assert.match(Object.values(problemsOf(STARTERS[0].head, left).parts)[0].of, /number or money/);
  assert.deepEqual(movePart(parts, parts[1].id, -1).map((p) => p.type), ["total", "field"]);
});
test("keys are never the same twice, and a name with no letters still gets one", () => {
  assert.equal(keyFrom("Bales", ["bales"]), "bales_2");
  assert.equal(keyFrom("123", []), "field");
  assert.match(keyFrom("Año de la yegua ".repeat(9), []), /^[a-z][a-z0-9_]{0,39}$/);
});
test("an unfinished app says what is missing beside each box", () => {
  const bad = problemsOf({ ...STARTERS[0].head, name: "" }, [newPart("checklist", [])]);
  assert.ok(bad.head.name); assert.ok(bad.parts.p1.label); assert.ok(bad.parts.p1.items);
  assert.ok(problemsOf(STARTERS[0].head, []).form);
});
const BLOCKS = [{ type: "field", key: "cost", label: "Cost", kind: "money" }, { type: "field", key: "ok", label: "Ok?", kind: "yes_no" }, { type: "checklist", key: "did", label: "Did", items: ["A", "B"] }];
test("what is typed becomes an entry and goes back into the boxes to change", () => {
  const { data } = entryFrom(BLOCKS, { cost: "$1,250.50", ok: "no", did: ["B", "gone"] }, []);
  assert.deepEqual(data, { cost: 1250.5, ok: false, did: ["B"] });
  assert.deepEqual(rawFrom(data), { cost: "1250.5", ok: "no", did: ["B"] });
  assert.match(entryFrom(BLOCKS, { cost: "lots" }, []).problem, /Cost must be a number/);
});
test("changing an older entry keeps a horse, a choice and a ticked line the app or the barn has lost since", () => {
  const blocks = [{ type: "field", key: "horse", label: "Horse", kind: "horse" }, { type: "field", key: "feed", label: "Feed", kind: "choice", options: ["Oats"] }, BLOCKS[2]];
  const old = { horse: { id: "h1", name: "Sold Bay" }, feed: "Bran", did: ["B", "gone"] }, now = forChanging(blocks, [{ id: "h2", name: "Dun" }], old);
  assert.deepEqual(now.horses.map((h) => h.id), ["h2", "h1"]);
  assert.deepEqual(entryFrom(now.blocks, rawFrom(old), now.horses).data, old);
  assert.deepEqual(blocks[1].options, ["Oats"], "the app itself changed");
});
test("a download can't run a formula in a spreadsheet", () => {
  const csv = entriesCsv([{ type: "field", key: "n", label: "Note", kind: "text" }], [{ id: "1", data: { n: "=HYPERLINK(1)" }, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" }]);
  assert.doesNotMatch(csv, /(^|[,"\n])=HYPERLINK/);
});
test("totals add up the saved entries", () => {
  const total = { type: "total", label: "All", how: "sum", field: "cost" };
  const entries = [1, 2.5].map((cost, id) => ({ id: String(id), data: { cost }, created_at: "", updated_at: "" }));
  assert.match(totalText(total, [...BLOCKS, total], entries), /3\.50/);
});
test("the AI's draft keeps only parts that work here", () => {
  const draft = draftFrom({ name: "Feed", tone: "purple", blocks: [
    { type: "field", key: "bales", label: "Bales", kind: "number" }, { type: "field", key: "bales", label: "Twice", kind: "text" }, { type: "script", text: "x" },
    { type: "link", label: "Out", to: "/admin" }, { type: "link", label: "Barn", to: "/barn" }, { type: "total", label: "None", how: "sum", field: "nope" },
    { type: "field", key: "pick", label: "Pick", kind: "choice" }, { type: "history" }, { type: "history" }] });
  assert.deepEqual(draft.blocks.map((b) => b.label ?? b.type), ["Bales", "Barn", "history"]);
  assert.equal(draft.head.name, "Feed"); assert.equal(draft.head.tone, "teal");
  for (const none of [null, {}, { blocks: [] }, { blocks: [{ type: "history" }] }]) assert.equal(draftFrom(none), null);
  assert.deepEqual(Object.keys(draftPromptVars()).sort(), ["icons", "parts", "screens"]);
});
test("a button in a made app opens only a screen on the list", () => {
  for (const to of ["/api/export", "/admin", "/horses/new", "https://bad.example"]) assert.equal(blocksSchema.safeParse([{ type: "link", label: "Out", to }]).success, false, to);
  assert.equal(blocksSchema.safeParse([{ type: "link", label: "Barn", to: "/barn" }]).success, true);
});
test("how an app stands is said in plain words", () => {
  assert.equal(madeState({ state: "live", open_state: "in_review" }).words, "Being checked");
  assert.equal(madeState({ state: "private", open_state: "draft" }).words, "Only you");
});
