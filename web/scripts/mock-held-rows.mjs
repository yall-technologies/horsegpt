// Dev-only: rows that the held change files seed (settings, phone countries, prompts), read straight from those files so the
// stand-in backend serves the same live values the app reads from the database. Nothing here is typed twice: change a value
// in the change file and the stand-in follows. Sample/stand-in use only; the real database gets these rows only when Kinnon
// says go on each file.
import { readFileSync, readdirSync } from "node:fs";
import { hasTable, rows, setRows } from "./mock-real.mjs";

const DIR = new URL("../supabase/migrations/", import.meta.url);
const files = readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort().map((f) => readFileSync(new URL(f, DIR), "utf8"));
const now = new Date().toISOString();

const SETTING = /\('([a-z0-9_]+)', '([^']*)'::jsonb, (true|false), (true|false), '((?:[^']|'')*)'/g;
const SETTING_TEXT = /\('([a-z0-9_]+)', to_jsonb\('((?:[^']|'')*)'::text\), (true|false), (true|false), '((?:[^']|'')*)'/g;
const PROMPT = /\('([a-z0-9_.]+)', \$p\$([\s\S]*?)\$p\$, '((?:[^']|'')*)'\)/g;
const COUNTRY = /\('([A-Z]{2})', '([^']+)', '(\d{1,3})', (\d+), (\d+), (\d+)\)/g;

function upsert(table, key, list) {
  if (!hasTable(table)) return;
  const have = new Map(rows(table).map((r) => [r[key], r]));
  for (const r of list) if (!have.has(r[key])) have.set(r[key], r);
  setRows(table, [...have.values()]);
}

export function seedHeld() {
  const all = files.join("\n");
  upsert("system_settings", "key", [
    ...[...all.matchAll(SETTING)].map((m) => ({
      key: m[1], value: JSON.parse(m[2]), is_public: m[3] === "true", owner_only: m[4] === "true", description: m[5].replace(/''/g, "'"), updated_at: now,
    })),
    ...[...all.matchAll(SETTING_TEXT)].map((m) => ({
      key: m[1], value: m[2].replace(/''/g, "'"), is_public: m[3] === "true", owner_only: m[4] === "true", description: m[5].replace(/''/g, "'"), updated_at: now,
    })),
  ]);
  upsert("phone_countries", "code", [...all.matchAll(COUNTRY)].map((m) => ({
    code: m[1], name: m[2], dial: m[3], national_min: Number(m[4]), national_max: Number(m[5]), enabled: true, sort_order: Number(m[6]), updated_at: now,
  })));
  upsert("prompts", "key", [...all.matchAll(PROMPT)].map((m, i) => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, key: m[1], version: 1, body: m[2], active: true, notes: m[3].replace(/''/g, "'"), created_by: null, created_at: now,
  })));
}
