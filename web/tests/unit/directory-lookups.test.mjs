// Directory and Services: which listings and businesses get looked up for a search, with the database stood in for.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const stub = (code) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
const STUBS = {
  "server-only": "",
  "@/lib/directory": "export const searchBusinesses = (a) => globalThis.listed(a);",
  "../data/call": "export const ask = (fn, args) => globalThis.own(fn, args);",
  "@core/supabase/server": "export const supabaseServer = async () => { throw new Error('no database here'); };",
  "@core/data/safe": "export const loadRows = async () => ({ rows: [] });",
};
registerHooks({ resolve(spec, ctx, next) {
  if (spec in STUBS) return stub(STUBS[spec]);
  const alias = /^@(core)?\/(.*)$/.exec(spec);
  if (alias) return next(new URL(`../../${alias[1] ? "src/core/" : ""}${alias[2]}.ts`, import.meta.url).href, ctx);
  return next(spec.startsWith("../domain/") ? `${spec}.ts` : spec, ctx);
} });
const root = "../../src/features/directory-services";
const { listedMatches } = await import(`${root}/services/listed-matches.ts`);
const { pickBusiness } = await import(`${root}/services/pick-business.ts`);
const { askFor } = await import(`${root}/services/ask-for.ts`);
const { readSearch } = await import(`${root}/domain/search.ts`);

const calls = [];
const answers = (rows, total = rows.length) => (a) => { calls.push(a); return Promise.resolve({ rows, total }); };

test("a filter only a business page can answer doesn't touch the public listings", async () => {
  calls.length = 0;
  globalThis.listed = answers([{ slug: "x" }]);
  assert.deepEqual(await listedMatches(readSearch({ stars: "4" })), { rows: [], total: 0, failed: false });
  assert.equal(calls.length, 0);
});

test("the town stands in when no words were typed", async () => {
  calls.length = 0;
  globalThis.listed = answers([{ slug: "sample-hill" }], 40);
  const r = await listedMatches(readSearch({ city: "Sampleton", state: "co" }));
  assert.deepEqual([r.total, r.failed, calls[0].q, calls[0].state, calls[0].type], [40, false, "Sampleton", "CO", null]);
});

test("a directory that doesn't answer is reported, not passed off as no matches", async () => {
  globalThis.listed = () => Promise.reject(new Error("down"));
  assert.deepEqual(await listedMatches(readSearch({ q: "vet" })), { rows: [], total: 0, failed: true });
});

test("one letter looks nothing up", async () => {
  calls.length = 0;
  globalThis.own = globalThis.listed = answers([{ id: "1" }]);
  assert.deepEqual(await pickBusiness("", { listings: true }), []);
  assert.deepEqual(await pickBusiness("a", { listings: true }), []);
  assert.equal(calls.length, 0);
});

test("businesses with their own page come before public listings", async () => {
  globalThis.own = async () => ({ rows: [{ id: "p1", name: "Sample Hill Farrier", city: "Sampleton", state: "CO" }] });
  globalThis.listed = answers([{ listing_id: "L2", slug: "sample-creek", name: "Sample Creek Feed", city: null, state: "TX" }]);
  assert.deepEqual(await pickBusiness("sa", { listings: true }), [
    { key: "p1", page: "p1", listing: null, name: "Sample Hill Farrier", where: "Sampleton, CO" },
    { key: "L2", page: null, listing: "sample-creek", name: "Sample Creek Feed", where: "TX" },
  ]);
});

test("listings are left alone when not asked for, and their failure keeps the rest", async () => {
  calls.length = 0;
  globalThis.own = async () => ({ rows: [{ id: "p1", name: "Sample Hill Farrier", city: null, state: null }] });
  globalThis.listed = answers([{ listing_id: "L2" }]);
  assert.equal((await pickBusiness("sample", { listings: false })).length, 1);
  assert.equal(calls.length, 0);
  globalThis.listed = () => Promise.reject(new Error("down"));
  assert.deepEqual((await pickBusiness("sample", { listings: true })).map((p) => p.key), ["p1"]);
});

test("asking about no businesses needs no database", async () => {
  assert.deepEqual(await askFor([]), []);
});
