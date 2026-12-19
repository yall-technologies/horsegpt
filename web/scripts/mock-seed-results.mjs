// Dev-only sample uploads, results and events for scripts/mock-supabase.mjs (split out to keep it under 300 lines).
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { rows, setRows } from "./mock-real.mjs";
import { buildProposal } from "../src/features/uploads-documents/domain/extract-core.ts";
import { exampleContext, exampleExtractions } from "../src/features/uploads-documents/domain/extract-example.ts";

export const ago = (h) => new Date(Date.now() - h * 3600_000).toISOString();
export const day = (d) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

// Adds rows to a table, replacing rows with the same key (id, or user_id for accounts).
export function merge(table, list) {
  const key = table === "accounts" ? "user_id" : "id";
  const ids = new Set(list.map((r) => r[key]));
  setRows(table, [...rows(table).filter((r) => !ids.has(r[key])), ...list]);
}

// Smart uploads, results and events, from the worked example (SAMPLE NOBLE GROVE's paper and his dam's Equistat report).
const RECORD = "11111111-1111-4111-8111-111111111111";
const WINTER = "44444444-4444-4444-8444-444444444444";
const REGISTRY = "12121212-1212-4121-8121-121212121212";
export function seedResults(ME) {
  const ex = JSON.parse(readFileSync(new URL("../tests/fixtures/extracted-example.json", import.meta.url), "utf8"));
  const extractions = exampleExtractions(ex);
  const ctx = exampleContext(ex);
  const p = buildProposal(extractions, ctx);
  merge("animals", [{ id: RECORD, owner_id: ME, name: "SAMPLE NOBLE GROVE", species: "horse", breed: "Quarter Horse", registry_ref: "6013271", visibility: "members", created_at: ago(1) }]);
  setRows("data_sources", [{ id: REGISTRY, name: "Registry data", kind: "registry", released: true, ai_allowed: true, killed: false, created_at: ago(900) }]);
  const batch = "22222222-2222-4222-8222-000000000000";
  setRows("uploads", [
    ...p.files.map((f, n) => ({ id: `22222222-2222-4222-8222-00000000000${n}`, owner_id: ME, file_path: `${ME}/uploads/${f.name}`, file_name: f.name, mime_type: f.name.endsWith(".pdf") ? "application/pdf" : "image/heic",
      size_bytes: 1_000_000, source: "app", batch_id: batch, title: null, kind_detected: n ? "results_report" : "registration_paper", animal_id: RECORD, visibility: "private",
      status: "saved", saved_at: ago(1), created_at: ago(1) })),
    { id: "33333333-3333-4333-8333-333333333333", owner_id: ME, file_path: `${ME}/uploads/${p.files[0].name}`, file_name: p.files[0].name, mime_type: "image/heic", size_bytes: 1_000_000,
      source: "app", batch_id: "33333333-3333-4333-8333-000000000000", kind_detected: "registration_paper", visibility: "private", status: "needs_review", created_at: ago(0.5) },
  ]);
  const ev = (id, name, starts_on, ends_on, city, state, o = {}) => ({ id, owner_id: null, name, starts_on, ends_on, city, state, status: "published", show_public: true, data_source_id: REGISTRY, created_at: ago(900), ...o });
  const events = [
    ev("e1000000-0000-4000-8000-000000000001", "The SUMMIT 2026", "2026-07-15", "2026-07-19", "Fort Worth", "TX"),
    ev("e1000000-0000-4000-8000-000000000002", "Ridgeline Mini Million Grand Prix", "2026-02-19", "2026-02-22", "Stephenville", "TX"),
    ev("e1000000-0000-4000-8000-000000000003", "Meadow Classic 2024", "2024-04-15", "2024-04-15", "Abilene", "TX"),
    ev("e1000000-0000-4000-8000-000000000004", "Ridgeline Las Vegas Fall Classic", "2023-10-31", "2023-10-31", "Las Vegas", "NV"),
    ev(WINTER, "Sample: Winter Series barrel race", day(9), day(10), "Sample town", "TX", { data_source_id: null, entries_close_at: `${day(3)}T23:00:00Z` }),
    ev("e1000000-0000-4000-8000-000000000006", "Sample: weekend jackpot", day(0), day(1), "Sample town", "TX", { data_source_id: null }),
    ev("e1000000-0000-4000-8000-000000000007", "Sample: spring futurity", day(60), day(63), "Sample town", "OK", { data_source_id: null, entries_close_at: `${day(40)}T23:00:00Z` }),
  ];
  const byName = new Map(events.map((e) => [e.name, e.id]));
  for (const r of ctx.results) if (r.event && !byName.has(r.event)) {
    const id = randomUUID();
    events.push(ev(id, r.event, r.date, r.date, r.place_name ?? null, null));
    byName.set(r.event, id);
  }
  merge("events", events);
  merge("results", ctx.results.map((r) => ({ id: /^[0-9a-f-]{36}$/.test(r.id) ? r.id : randomUUID(), event_id: byName.get(r.event) ?? null, data_source_id: REGISTRY, horse_name: r.horse_name,
    animal_id: r.horse_name === "SAMPLE NOBLE GROVE" ? RECORD : null, rider_name: r.rider ?? null, division: r.division ?? null, place: r.place ?? null,
    money_cents: r.money == null ? null : Math.round(r.money * 100), time_text: r.time ?? null, status: "official", created_at: ago(900) })));
  // Runs from the Equistat report, saved as the member's own (they stay private until matched).
  merge("app_runs", p.reportResults.map((r) => ({ id: randomUUID(), owner_id: ME, animal_id: RECORD, horse_name: "MORNING MESA", rider_name: r.rider ?? null, event_name: r.event,
    class_name: r.className ?? null, division: r.division ?? null, run_on: r.date ?? null, place: r.place ?? null, money_cents: r.money == null ? null : Math.round(r.money * 100),
    source: "upload", upload_id: "22222222-2222-4222-8222-000000000001", verification: "unverified", visibility: "private", created_at: ago(1) })));
  setRows("entries", [{ id: "45454545-4545-4545-8545-454545454545", event_id: WINTER, animal_id: RECORD, horse_name: "SAMPLE NOBLE GROVE", rider_name: "Sample Rider", status: "entered", fee_cents: 12_500, created_at: ago(24) }]);
}
