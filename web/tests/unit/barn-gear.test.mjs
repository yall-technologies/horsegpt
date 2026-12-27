// The gear home's "needs attention" list, on a made-up barn.
import { test } from "node:test";
import assert from "node:assert/strict";
import { needsAttention } from "../../src/features/barn-manager/domain/gear.ts";

const TODAY = "2026-02-01", WARN = 14;
const machine = (id, more = {}) => ({ id, name: id, state: "here", meter: null, meter_unit: "hours", service_every: null, service_days: null, serviced_at: null, serviced_on: null, ...more });
const pick = (given) => needsAttention({ machines: [], repairs: [], items: [], ...given }, TODAY, WARN);
const words = (row) => row.tags.map((t) => t.words);

test("a barn with nothing wrong has an empty list", () => {
  assert.deepEqual(pick({ machines: [machine("tractor")], items: [{ id: "saddle", name: "saddle", details: { lent: null } }] }), []);
});

test("machines show for service due or soon, and for not being here", () => {
  const rows = pick({ machines: [
    machine("tractor", { meter: 260, service_every: 250, serviced_at: 0 }),
    machine("mower", { service_days: 40, serviced_on: "2026-01-01" }),
    machine("trailer", { state: "stolen" }),
    machine("truck", { service_days: 300, serviced_on: "2026-01-01" }),
  ] });
  assert.deepEqual(rows.map((r) => [r.name, words(r)]), [["tractor", ["Service due"]], ["mower", ["Service soon"]], ["trailer", ["Stolen"]]]);
  assert.equal(rows[0].href, "/barn/machines#tractor");
  assert.equal(rows[2].service, undefined);
});

test("only open repairs on a machine are listed, with the machine's name", () => {
  const rows = pick({ machines: [machine("tractor")], repairs: [
    { id: "a", title: "Flat tire", equipment_id: "tractor" },
    { id: "b", title: "Gate latch", equipment_id: null },
    { id: "c", title: "Torn strap", equipment_id: "halter" },
  ] });
  assert.deepEqual(rows.map((r) => [r.name, r.on, r.href]), [["Flat tire", "tractor", "/barn/repairs"]]);
});

test("things lent out are listed once, with who has them", () => {
  const rows = pick({
    machines: [machine("drill", { state: "lent" }), machine("saw")],
    items: ["drill", "saw", "saddle"].map((id) => ({ id, name: id, details: { lent: { to: "Sam" } } })),
  });
  assert.deepEqual(rows.map((r) => [r.name, words(r), r.lentTo, r.href.split("#")[0]]), [
    ["drill", ["Lent out"], "Sam", "/barn/machines"],
    ["saw", ["Lent out"], "Sam", "/barn/machines"],
    ["saddle", ["Lent out"], "Sam", "/barn/tack"],
  ]);
});
