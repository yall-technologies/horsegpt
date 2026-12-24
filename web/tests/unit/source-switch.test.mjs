// Switching a source off leaves none of its records in any answer, and leaves the others alone (SAAS-192).
import { test } from "node:test";
import assert from "node:assert/strict";
import { pageOff, serveRecords } from "../../src/core/records/serve-records.ts";
import { pickSources } from "../../src/features/ingestion/domain/source-row.ts";

const WPRA = { hosts: ["wpra.com"], labels: ["WPRA", "wpra.com"], refs: ["wpra-", "wpra_"], reads: ["horsegpt_wpra_"] };
const NRHA = { hosts: ["nrha.com"], labels: ["NRHA show results"], refs: ["eq_reining"], reads: [] };
const EVENTS = { 7: { label: "NRHA show results", url: null }, 8: { label: "Other shows", url: null } };
const from = async (_src, refs) => refs.filter((r) => EVENTS[r]).map((ref) => ({ ref, ...EVENTS[ref] }));
const serve = (fn, args, data, off = [WPRA, NRHA], ask = from) => serveRecords(off, fn, args, data, ask);

test("nothing changes while every source is on", async () => {
  const rows = [{ source_label: "WPRA", money: 5 }];
  assert.equal(await serve("horsegpt_results_for", {}, rows, []), rows);
});

test("rows go by label, by web address and by record number", async () => {
  const keep = { source_label: "SGP", source_url: "https://sgpevents.net/1", event_ref: "55", money: 9 };
  const rows = [keep, { source_label: "WPRA" }, { source_label: "Barrel results", source_url: "https://www.wpra.com/x" }, { source_label: null, event_ref: "wpra-12" }];
  assert.deepEqual(await serve("horsegpt_results_for", { p_ref: "a horse" }, rows), [keep]);
  assert.deepEqual(await serve("horsegpt_sale_results", {}, [{ source_url: "https://notwpra.com/x" }]), [{ source_url: "https://notwpra.com/x" }]);
});

test("a lookup or a board that is only theirs answers with nothing", async () => {
  assert.deepEqual(await serve("horsegpt_wpra_rider_seasons", { p_ref: "x" }, [{ season: 2026 }]), []);
  assert.deepEqual(await serve("horsegpt_standings", { p_board: "wpra_barrels" }, [{ name: "A" }]), []);
  assert.deepEqual(await serve("horsegpt_event_results", { p_src: "barrel", p_ref: "wpra-1" }, [{ horse: "A" }]), []);
});

test("events that don't say where they came from are looked up, and stay hidden if that fails", async () => {
  const rows = [{ src: "equine", ref: "7" }, { src: "equine", ref: "8" }];
  assert.deepEqual(await serve("horsegpt_events_find", {}, rows), [rows[1]]);
  assert.deepEqual(await serve("horsegpt_events_find", {}, rows, [NRHA], async () => { throw new Error("down"); }), []);
  assert.deepEqual(await serve("horsegpt_event_results", { p_src: "equine", p_ref: "7" }, [{ horse: "A" }]), []);
  assert.equal((await serve("horsegpt_event_results", { p_src: "equine", p_ref: "8" }, [{ horse: "A" }])).length, 1);
  assert.equal(await serve("horsegpt_event_extra", { p_src: "barrel", p_ref: "8" }, { platform: "WPRA" }), null);
  assert.equal(await serve("horsegpt_event_extra", { p_src: "barrel", p_ref: "8" }, { details: { source_url: "https://wpra.com/e" } }), null);
});

test("totals that mix sources are left out, names stay", async () => {
  assert.deepEqual(await serve("horsegpt_entity_person", {}, [{ name: "A", results: 4, money: 10 }]), [{ name: "A", results: null, money: null }]);
  assert.deepEqual(await serve("horsegpt_stallions", {}, [{ stallion: "A", programs: ["WPRA", "Ruby Buckle"] }, { stallion: "B", programs: ["WPRA"] }]), [{ stallion: "A", programs: ["Ruby Buckle"] }]);
});

test("saved web pages follow the switch, and off sources list first", () => {
  assert.equal(pageOff([WPRA], "https://www.wpra.com/standings"), true);
  assert.equal(pageOff([WPRA], null), false);
  const row = (name, killed) => ({ id: name, name, killed, killed_at: null, match_hosts: [`${name.toLowerCase()}.com`] });
  assert.deepEqual(pickSources([row("Beta", false), row("Alpha", false), row("Zed", true)], "").map((r) => r.name), ["Zed", "Alpha", "Beta"]);
  assert.deepEqual(pickSources([row("Beta", false), row("Alpha", false)], "beta.com").map((r) => r.name), ["Beta"]);
});
