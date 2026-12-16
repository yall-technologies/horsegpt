// Dev-only: the real backend's names for scripts/mock-supabase.mjs. Only tables, views and functions that exist in
// supabase/migrations (listed in scripts/mock-schema.json, made by scripts/mock-schema-gen.mjs) are answered:
//   - tables: an in-memory store with the PostgREST features the app uses (select with embeds and counts, filters,
//     order, limit/offset, insert, update, upsert, delete). Unknown columns are refused like PostgREST does.
//   - functions: sample answers for the screens' functions; any other real function gets an empty answer of the
//     right kind (no rows, null). A name that isn't in the backend gets PostgREST's "not found" (PGRST202/PGRST205).
// Sample data only (no real people).
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

export const SCHEMA = JSON.parse(readFileSync(new URL("./mock-schema.json", import.meta.url), "utf8"));
export const hasTable = (t) => Object.hasOwn(SCHEMA.tables, t);
export const hasFunction = (f) => Object.hasOwn(SCHEMA.functions, f);

// ---------------------------------------------------------------- the table store
export const store = {}; // table -> rows
export const rows = (t) => (store[t] ??= []);
export function setRows(t, list) {
  if (!hasTable(t)) throw new Error(`mock data for ${t}: not a table or view in the backend`);
  for (const r of list) for (const k of Object.keys(r)) if (!SCHEMA.tables[t].includes(k)) throw new Error(`mock data for ${t}: no column ${k}`);
  store[t] = list;
}

// How embeds join when the usual <thing>_id names don't fit (parent -> embed -> [parent column, embed column]).
const JOINS = {
  "events.profiles": ["producer_profile_id", "id"],
  "knowledge_sources.knowledge_chunks": ["id", "source_id"],
  "answer_test_results.answer_test_questions": ["question_id", "id"],
  "care_records.expenses": ["id", "care_record_id"],
};
const singular = (t) => t.replace(/ies$/, "y").replace(/sses$/, "ss").replace(/s$/, "");
function joinOf(parent, embed) {
  if (JOINS[`${parent}.${embed}`]) return JOINS[`${parent}.${embed}`];
  const pc = SCHEMA.tables[parent] ?? []; const ec = SCHEMA.tables[embed] ?? [];
  if (pc.includes(`${singular(embed)}_id`)) return [`${singular(embed)}_id`, "id", true];
  if (ec.includes(`${singular(parent)}_id`)) return ["id", `${singular(parent)}_id`, false];
  return null;
}
function splitTop(s) {
  const out = []; let depth = 0; let start = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") depth++; else if (s[i] === ")") depth--;
    else if (s[i] === "," && depth === 0) { out.push(s.slice(start, i)); start = i + 1; }
  }
  out.push(s.slice(start));
  return out.map((x) => x.trim()).filter(Boolean);
}
class Refused extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }
function project(table, row, select) {
  const out = {};
  for (const part of splitTop(select || "*")) {
    if (part === "*") { Object.assign(out, Object.fromEntries(SCHEMA.tables[table].map((c) => [c, row[c] ?? null]))); continue; }
    const paren = part.indexOf("(");
    if (paren > 0) {
      let head = part.slice(0, paren); let alias = null;
      if (head.includes(":")) [alias, head] = head.split(":");
      const name = head.split("!")[0];
      if (!hasTable(name)) throw new Refused(400, "PGRST200", `Could not find a relationship between '${table}' and '${name}' in the schema cache`);
      const j = joinOf(table, name);
      if (!j) throw new Refused(400, "PGRST200", `Could not find a relationship between '${table}' and '${name}' in the schema cache`);
      const inner = part.slice(paren + 1, -1);
      const matches = rows(name).filter((r) => r[j[1]] != null && r[j[1]] === row[j[0]]);
      const many = JOINS[`${table}.${name}`] ? j[0] === "id" : j[2] === false;
      out[alias ?? name] = inner === "count" ? [{ count: matches.length }] : many ? matches.map((r) => project(name, r, inner)) : (matches[0] ? project(name, matches[0], inner) : null);
      continue;
    }
    let [alias, col] = part.includes(":") && !part.includes("::") ? part.split(":") : [null, part];
    col = col.replace(/::.*/, "");
    if (!SCHEMA.tables[table].includes(col)) throw new Refused(400, "42703", `column ${table}.${col} does not exist`);
    out[alias ?? col] = row[col] ?? null;
  }
  return out;
}
const unq = (v) => v.replace(/^"|"$/g, "");
const list = (v) => splitTop(v.replace(/^\(|\)$/g, "")).map(unq);
function test(row, col, expr) {
  let neg = false; let e = expr;
  if (e.startsWith("not.")) { neg = true; e = e.slice(4); }
  const dot = e.indexOf("."); const op = e.slice(0, dot); const arg = e.slice(dot + 1);
  const v = row[col];
  const cmp = (a, b) => (typeof a === "number" ? a - Number(b) : String(a).localeCompare(String(b)));
  let ok;
  switch (op) {
    case "eq": ok = v != null && String(v) === arg; break;
    case "neq": ok = v != null && String(v) !== arg; break;
    case "gt": ok = v != null && cmp(v, arg) > 0; break;
    case "gte": ok = v != null && cmp(v, arg) >= 0; break;
    case "lt": ok = v != null && cmp(v, arg) < 0; break;
    case "lte": ok = v != null && cmp(v, arg) <= 0; break;
    case "is": ok = arg === "null" ? v == null : String(v) === arg; break;
    case "in": ok = list(arg).includes(String(v)); break;
    case "like": case "ilike": { const re = new RegExp(`^${arg.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`, op === "ilike" ? "i" : ""); ok = v != null && re.test(String(v)); break; }
    case "cs": { try { const want = JSON.parse(arg.startsWith("{") && !arg.startsWith("{\"") ? `[${list(arg.replace(/^\{|\}$/g, "")).map((x) => JSON.stringify(x)).join(",")}]` : arg); ok = Array.isArray(v) && (Array.isArray(want) ? want : [want]).every((w) => v.some((x) => (typeof w === "object" ? Object.entries(w).every(([k, y]) => x?.[k] === y) : x === w))); } catch { ok = false; } break; }
    case "ov": ok = Array.isArray(v) && list(arg.replace(/^\{|\}$/g, "")).some((x) => v.map(String).includes(x)); break;
    default: throw new Refused(400, "PGRST100", `operator not in the mock: ${op}`);
  }
  return neg ? !ok : ok;
}
const RESERVED = new Set(["select", "order", "limit", "offset", "columns", "on_conflict"]);
function filtered(table, params) {
  const cols = SCHEMA.tables[table];
  return rows(table).filter((r) => [...params.entries()].every(([k, v]) => {
    if (RESERVED.has(k)) return true;
    if (k === "or") return splitTop(v.replace(/^\(|\)$/g, "")).some((t) => { const d = t.indexOf("."); return test(r, t.slice(0, d), t.slice(d + 1)); });
    if (!cols.includes(k)) throw new Refused(400, "42703", `column ${table}.${k} does not exist`);
    return test(r, k, v);
  }));
}
function ordered(list, order) {
  if (!order) return list;
  const keys = order.split(",").map((s) => s.split("."));
  return [...list].sort((a, b) => {
    for (const [k, dir, nulls] of keys) {
      const x = a[k]; const y = b[k];
      if (x == null || y == null) { if (x == null && y == null) continue; const first = nulls === "nullsfirst" || (!nulls && dir === "desc"); return (x == null) === first ? -1 : 1; }
      const c = typeof x === "number" ? x - y : String(x).localeCompare(String(y));
      if (c) return dir === "desc" ? -c : c;
    }
    return 0;
  });
}
const DEFAULTS = (table, me) => ({ id: randomUUID(), created_at: new Date().toISOString(), ...(SCHEMA.tables[table].includes("owner_id") ? { owner_id: me } : {}),
  ...(SCHEMA.tables[table].includes("created_by") ? { created_by: me } : {}), ...(SCHEMA.tables[table].includes("author") ? { author: me } : {}),
  ...(SCHEMA.tables[table].includes("user_id") ? { user_id: me } : {}), ...(SCHEMA.tables[table].includes("follower") ? { follower: me } : {}),
  ...(SCHEMA.tables[table].includes("reporter") ? { reporter: me } : {}) });

// One /rest/v1/<table> request. Returns { status, body, headers }.
export function tableRequest(table, method, url, body, headers, me) {
  if (!hasTable(table)) return { status: 404, body: { code: "PGRST205", message: `Could not find the table 'horsegpt.${table}' in the schema cache` } };
  try {
    const p = url.searchParams;
    const single = String(headers.accept ?? "").includes("vnd.pgrst.object");
    const prefer = String(headers.prefer ?? "");
    const shape = (list) => list.map((r) => project(table, r, p.get("select") ?? "*"));
    const answer = (status, list) => {
      if (single) return list.length === 1 ? { status, body: list[0] } : { status: 406, body: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${list.length} rows` } };
      return { status, body: list };
    };
    if (method === "GET" || method === "HEAD") {
      let out = ordered(filtered(table, p), p.get("order"));
      const total = out.length;
      const off = Number(p.get("offset") ?? 0); const lim = p.get("limit");
      out = out.slice(off, lim ? off + Number(lim) : undefined);
      const range = { "content-range": `${out.length ? `${off}-${off + out.length - 1}` : "*"}/${/count=/.test(prefer) ? total : "*"}` };
      return { ...answer(200, method === "HEAD" ? [] : shape(out)), headers: range };
    }
    if (method === "POST") {
      const input = Array.isArray(body) ? body : [body];
      for (const r of input) for (const k of Object.keys(r)) if (!SCHEMA.tables[table].includes(k)) throw new Refused(400, "PGRST204", `Could not find the '${k}' column of '${table}' in the schema cache`);
      const conflict = p.get("on_conflict")?.split(",");
      const added = [];
      for (const r of input) {
        const dup = conflict && rows(table).find((x) => conflict.every((c) => String(x[c]) === String({ ...DEFAULTS(table, me), ...r }[c])));
        if (dup) { if (!/ignore-duplicates/.test(prefer)) Object.assign(dup, r); continue; }
        const row = { ...DEFAULTS(table, me), ...r };
        rows(table).push(row);
        added.push(row);
      }
      return /return=representation/.test(prefer) ? answer(201, shape(added)) : { status: 201, body: null };
    }
    if (method === "PATCH") {
      for (const k of Object.keys(body ?? {})) if (!SCHEMA.tables[table].includes(k)) throw new Refused(400, "PGRST204", `Could not find the '${k}' column of '${table}' in the schema cache`);
      const hit = filtered(table, p);
      hit.forEach((r) => Object.assign(r, body));
      return /return=representation/.test(prefer) ? answer(200, shape(hit)) : { status: 204, body: null };
    }
    if (method === "DELETE") {
      const hit = new Set(filtered(table, p));
      store[table] = rows(table).filter((r) => !hit.has(r));
      return /return=representation/.test(prefer) ? answer(200, shape([...hit])) : { status: 204, body: null };
    }
    return { status: 405, body: { message: "method not in the mock" } };
  } catch (e) {
    if (e instanceof Refused) return { status: e.status, body: { code: e.code, message: e.message } };
    throw e;
  }
}

// An empty answer of the right kind for a real function the mock has no sample for.
export function emptyAnswer(name) {
  const o = SCHEMA.functions[name]?.[0];
  if (!o) return { status: 404, body: { code: "PGRST202", message: `Could not find the function horsegpt.${name} in the schema cache` } };
  if (o.returns === "rows") return { status: 200, body: [] };
  if (o.returns === "void") return { status: 204, body: null };
  return { status: 200, body: o.type === "boolean" ? false : null };
}

// ---------------------------------------------------------------- calendar_range: repeats expanded into dates
const DAY = 86_400_000;
const STEP = { hourly: 3600_000, daily: DAY, weekly: 7 * DAY };
export function calendarRange(body) {
  const from = Date.parse(body.p_from); const to = Date.parse(body.p_to);
  const areas = body.p_areas ?? null;
  const out = [];
  for (const e of rows("calendar_events")) {
    if (areas && !areas.includes(e.area_code)) continue;
    const start = Date.parse(e.starts_at);
    const step = STEP[e.repeat_freq] ? STEP[e.repeat_freq] * (e.repeat_interval ?? 1) : e.repeat_freq === "monthly" ? 30 * DAY : e.repeat_freq === "yearly" ? 365 * DAY : null;
    for (let n = 0, t = start; t <= to && n < (e.repeat_count ?? (step ? 2000 : 1)); n++, t += step ?? Infinity) {
      if (t < from) continue;
      const animal = rows("animals").find((a) => a.id === e.animal_id);
      out.push({ event_id: e.id, occurs_at: new Date(t).toISOString(), ends_at: null, original_at: new Date(t).toISOString(), occurrence_no: n + 1, title: e.title,
        kind: e.kind, area_code: e.area_code, area_name: null, area_icon: null, area_color: null, animal_id: e.animal_id, animal_name: animal?.barn_name ?? animal?.name ?? null,
        barn_id: e.barn_id, status: e.status, all_day: e.all_day, repeat_freq: e.repeat_freq, assignees: null, record_kind: e.record_kind ?? null, notes: e.notes });
      if (!step) break;
    }
  }
  return out;
}
