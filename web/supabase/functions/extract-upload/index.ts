// HorseGPT extract-upload edge function (Deno, Supabase Edge Runtime).
//
// What it does: takes the next waiting file from the reading queue (horsegpt.extraction_claim_next, callable
// only with the service key), downloads it from the private "records" bucket, asks an AI vision model to read
// it with the matching template, blanks card and bank numbers, checks report totals, and writes the fields
// back (horsegpt.extraction_complete) or records the failure (horsegpt.extraction_fail). It never saves
// records: the member reviews and taps Save in the app.
//
// Secrets come only from the environment (Deno.env):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   set by Supabase for every edge function
//   EXTRACT_UPLOAD_SECRET                      shared with pg_cron (Vault: horsegpt_extract_upload_secret)
//   GEMINI_API_KEY (or EXTRACT_API_KEY)        key for the reading model
//   EXTRACT_API_URL   optional, default https://generativelanguage.googleapis.com/v1beta (Gemini REST API)
//   EXTRACT_MODEL     optional, default gemini-2.5-flash-lite
//   EXTRACT_BATCH     optional, files per call, default 3
// Deploy with JWT verification off (the function checks EXTRACT_UPLOAD_SECRET or the service key itself):
//   supabase functions deploy extract-upload --no-verify-jwt
//
// Everything above the "server" section is pure and unit-tested in supabase/test/rls_uploads.mjs.

export const DEFAULT_API_URL = "https://generativelanguage.googleapis.com/v1beta";
export const DEFAULT_MODEL = "gemini-2.5-flash-lite";
export const INLINE_MAX_BYTES = 14 * 1024 * 1024; // base64 grows ~4/3; Gemini inline requests stop at 20 MB

export const RECORD_TYPES = [
  "registration_certificate", "earnings_report", "show_record", "results_sheet", "draw_sheet", "standings",
  "coggins", "health_certificate", "vaccine_record", "vet_record", "vet_bill", "farrier_note", "receipt_invoice",
  "membership_card", "dna_report", "nomination_receipt", "breeding_certificate", "bill_of_sale", "event_flyer",
  "horse_photo", "run_video", "riding_video", "barn_app_export", "other", "unknown",
] as const;

export const GROUPS = [
  "document", "horse", "pedigree", "people", "results", "dates", "care", "money", "membership", "event", "other",
] as const;

export type TemplateField = { field: string; grp?: string };
export type Template = {
  id: string;
  record_type: string;
  name: string;
  fields: TemplateField[];
  instructions?: string | null;
};
export type Claim = {
  job_id: string;
  upload_id: string;
  file_path: string;
  mime_type: string;
  size_bytes: number;
  kind_hint: string | null;
  model: string | null;
  attempt: number;
  templates: Template[];
};
export type FieldRow = {
  field: string;
  grp: string;
  label: string | null;
  value: string | null;
  value_json: unknown;
  unknown: boolean;
  confidence: number | null;
  page: number | null;
  box: { x: number; y: number; w: number; h: number } | null;
  region: string | null;
  quote: string | null;
};
export type TagRow = { target_kind: "date" | "place"; tag_date?: string; place?: string; label?: string };
export type ExtractionResult = {
  kind: string;
  kind_confidence: number | null;
  template_id: string | null;
  report_date: string | null;
  retake_tip: string | null;
  checks: Record<string, unknown>;
  fields: FieldRow[];
  tags: TagRow[];
  model?: string;
  ms?: number;
};
export type ReadMode = "inline" | "file_api" | "text" | "skip";

export class PermanentError extends Error {}

// ---------------------------------------------------------------------------
// card and bank numbers (UPL-40)
// ---------------------------------------------------------------------------
const SENSITIVE_FIELD = /(card|bank|routing|iban|account_no|account_number|acct|cvv|ssn)/;
const CHIP_FIELD = /(microchip|chip|tattoo)/;

export function luhnOk(digits: string): boolean {
  if (!/^[0-9]+$/.test(digits)) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (alt) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function redactCardNumbers(text: string): string {
  return text.replace(/(?<![0-9])[0-9](?:[ -]?[0-9]){12,18}(?![0-9])/g, (m) => {
    const digits = m.replace(/[^0-9]/g, "");
    return digits.length >= 13 && digits.length <= 19 && luhnOk(digits) ? "[number removed]" : m;
  });
}

export function redactRow(row: FieldRow): FieldRow {
  if (SENSITIVE_FIELD.test(row.field)) {
    return { ...row, value: null, value_json: null, quote: null, unknown: false };
  }
  if (CHIP_FIELD.test(row.field)) return row;
  let valueJson = row.value_json;
  if (valueJson !== null && valueJson !== undefined) {
    const s = JSON.stringify(valueJson);
    const r = redactCardNumbers(s);
    if (r !== s) {
      try {
        valueJson = JSON.parse(r);
      } catch {
        valueJson = null;
      }
    }
  }
  return {
    ...row,
    value: row.value === null ? null : redactCardNumbers(row.value),
    quote: row.quote === null ? null : redactCardNumbers(row.quote),
    value_json: valueJson,
  };
}

// ---------------------------------------------------------------------------
// prompt and model output
// ---------------------------------------------------------------------------
export function buildPrompt(templates: Template[], kindHint: string | null): string {
  const lines: string[] = [
    "You read horse paperwork, photos and reports for HorseGPT. Return ONLY one JSON object, no prose.",
    `First decide the document kind, one of: ${RECORD_TYPES.join(", ")}.`,
    kindHint ? `The member said it is probably: ${kindHint}. Check that; do not trust it blindly.` : "",
    "If a template below matches, use its field names exactly and read every field it lists.",
    "Rules:",
    "- Never guess. If a field is missing, unreadable or a placeholder, set value null and unknown true, and still give the quote you saw.",
    "- quote = the exact printed words you read for that field. page = 1-based page. box = {x,y,w,h} as fractions of the page.",
    "- confidence = 0 to 1, how sure you are of that one field.",
    "- Dates as YYYY-MM-DD. Money as plain numbers. Keep names in the case printed.",
    "- Never read or copy card numbers, bank account or routing numbers, or social security numbers.",
    "- If the photo is rotated, blurry, cut off or too dark to read, set retake_tip to one short tip (for example 'Lay the paper flat and fill the screen').",
    "- report_date = the date the report was run or printed, if shown.",
    "- For photos and videos, add tags for the date taken and the place if you can see them.",
    "Output shape:",
    '{"kind":"...","kind_confidence":0.0,"template":"<template name or null>","report_date":null,"retake_tip":null,' +
      '"fields":[{"field":"horse.reg_no","group":"horse","label":"Registration number","value":"...","value_json":null,' +
      '"unknown":false,"confidence":0.0,"page":1,"box":{"x":0,"y":0,"w":0,"h":0},"region":"...","quote":"..."}],' +
      '"tags":[{"kind":"date","date":"YYYY-MM-DD"},{"kind":"place","place":"..."}]}',
    `Field groups: ${GROUPS.join(", ")}.`,
    "Templates:",
  ];
  for (const t of templates) {
    const names = (t.fields ?? []).map((f) => f.field).join(", ");
    lines.push(`* ${t.name} (kind ${t.record_type}): ${names}${t.instructions ? `. Notes: ${t.instructions}` : ""}`);
  }
  return lines.filter((l) => l !== "").join("\n");
}

export function parseModelJson(text: string): Record<string, unknown> {
  let t = text.trim();
  const fence = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  if (fence) t = fence[1];
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("model did not return JSON");
  const parsed: unknown = JSON.parse(t.slice(start, end + 1));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("model JSON is not an object");
  return parsed as Record<string, unknown>;
}

function str(v: unknown, max: number): string | null {
  if (v === null || v === undefined) return null;
  const s = typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : null;
  if (s === null) return null;
  const t = s.trim();
  return t === "" ? null : t.slice(0, max);
}
function num01(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return null;
  return Math.min(1, Math.max(0, n));
}
function isoDate(v: unknown): string | null {
  const s = str(v, 40);
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s;
}
export function cleanFieldName(v: unknown): string | null {
  const s = str(v, 200);
  if (!s) return null;
  const c = s.toLowerCase().replace(/[^a-z0-9_.[\]-]/g, "_").slice(0, 120);
  return c === "" ? null : c;
}

export function normalizeResult(raw: Record<string, unknown>, templates: Template[]): ExtractionResult {
  const kindRaw = str(raw.kind, 60);
  const kind = kindRaw && (RECORD_TYPES as readonly string[]).includes(kindRaw) ? kindRaw : "unknown";
  const tplName = str(raw.template, 120);
  const tpl = templates.find((t) => t.name === tplName) ?? templates.find((t) => t.record_type === kind) ?? null;
  const fields: FieldRow[] = [];
  const rawFields = Array.isArray(raw.fields) ? raw.fields : [];
  for (const f of rawFields.slice(0, 3000)) {
    if (!f || typeof f !== "object") continue;
    const o = f as Record<string, unknown>;
    const field = cleanFieldName(o.field);
    if (!field) continue;
    const grpRaw = str(o.group ?? o.grp, 40);
    const tplGrp = tpl?.fields.find((x) => x.field === field)?.grp;
    const grp = grpRaw && (GROUPS as readonly string[]).includes(grpRaw) ? grpRaw : tplGrp ?? "other";
    let value = str(o.value, 4000);
    if (value && /^unknown$/i.test(value)) value = null;
    const vj = o.value_json;
    const valueJson = vj && typeof vj === "object" ? vj : null;
    const unknown = o.unknown === true || (value === null && valueJson === null);
    let box: FieldRow["box"] = null;
    if (o.box && typeof o.box === "object") {
      const b = o.box as Record<string, unknown>;
      const x = num01(b.x), y = num01(b.y), w = num01(b.w), h = num01(b.h);
      if (x !== null && y !== null && w !== null && h !== null) box = { x, y, w, h };
    }
    const pageN = typeof o.page === "number" ? Math.trunc(o.page) : Number(o.page);
    fields.push(redactRow({
      field,
      grp,
      label: str(o.label, 120),
      value: unknown ? null : value,
      value_json: unknown ? null : valueJson,
      unknown,
      confidence: num01(o.confidence),
      page: Number.isInteger(pageN) && pageN >= 1 && pageN <= 10000 ? pageN : null,
      box,
      region: str(o.region, 200),
      quote: str(o.quote, 1000),
    }));
  }
  const tags: TagRow[] = [];
  for (const t of Array.isArray(raw.tags) ? raw.tags.slice(0, 20) : []) {
    if (!t || typeof t !== "object") continue;
    const o = t as Record<string, unknown>;
    const k = o.kind ?? o.target_kind;
    const d = isoDate(o.date ?? o.tag_date);
    const p = str(o.place, 120);
    if (k === "date" && d) tags.push({ target_kind: "date", tag_date: d });
    else if (k === "place" && p) tags.push({ target_kind: "place", place: p });
  }
  return {
    kind,
    kind_confidence: num01(raw.kind_confidence),
    template_id: tpl ? tpl.id : null,
    report_date: isoDate(raw.report_date),
    retake_tip: str(raw.retake_tip, 300),
    checks: checkEarnings(fields),
    fields,
    tags,
  };
}

// ---------------------------------------------------------------------------
// report math (UPL-08): per-run money must add up to the printed yearly and lifetime totals
// ---------------------------------------------------------------------------
function cents(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[$,\s]/g, "")) : NaN;
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}
function yearOf(date: unknown): string | null {
  const s = typeof date === "string" ? date.trim() : "";
  let m = s.match(/^(\d{4})-\d{2}-\d{2}$/);
  if (m) return m[1];
  m = s.match(/^\d{1,2}\/\d{1,2}\/(\d{2}|\d{4})$/);
  if (m) {
    if (m[1].length === 4) return m[1];
    const yy = Number(m[1]);
    return String(2000 + yy > new Date().getUTCFullYear() + 1 ? 1900 + yy : 2000 + yy);
  }
  return null;
}

export function checkEarnings(fields: FieldRow[]): Record<string, unknown> {
  const runs = fields.filter((f) => /^results\[\d+\]$/.test(f.field) && f.value_json && typeof f.value_json === "object");
  if (runs.length === 0) return {};
  let total = 0;
  let unreadable = 0;
  const byYear: Record<string, number> = {};
  for (const r of runs) {
    const o = r.value_json as Record<string, unknown>;
    const c = cents(o.money);
    if (c === null) {
      unreadable++;
      continue;
    }
    total += c;
    const y = yearOf(o.date);
    if (y) byYear[y] = (byYear[y] ?? 0) + c;
  }
  const out: Record<string, unknown> = { runs: runs.length, runs_unreadable: unreadable, runs_total: total / 100 };
  const life = fields.find((f) => f.field === "earnings_lifetime");
  const lifeC = life ? cents(life.value ?? (life.value_json as unknown)) : null;
  if (lifeC !== null) {
    out.lifetime_printed = lifeC / 100;
    out.lifetime_ok = lifeC === total && unreadable === 0;
  }
  const yearsField = fields.find((f) => f.field === "earnings_by_year");
  if (yearsField && yearsField.value_json && typeof yearsField.value_json === "object") {
    const years: Record<string, { printed: number; computed: number; ok: boolean }> = {};
    let allOk = true;
    for (const [y, v] of Object.entries(yearsField.value_json as Record<string, unknown>)) {
      const p = cents(v);
      if (p === null) continue;
      const c = byYear[y] ?? 0;
      years[y] = { printed: p / 100, computed: c / 100, ok: p === c };
      if (p !== c) allOk = false;
    }
    out.by_year = years;
    out.by_year_ok = allOk && unreadable === 0;
  }
  out.ok = out.lifetime_ok !== false && out.by_year_ok !== false && unreadable === 0;
  return out;
}

// ---------------------------------------------------------------------------
// files and the model API
// ---------------------------------------------------------------------------
export function readMode(mime: string, size: number): ReadMode {
  if (mime.startsWith("video/")) return "skip"; // videos are tagged in the app, not read
  if (mime === "text/csv") return size <= INLINE_MAX_BYTES ? "text" : "skip";
  if (mime.startsWith("image/") || mime === "application/pdf") return size <= INLINE_MAX_BYTES ? "inline" : "file_api";
  return "skip"; // Word and Excel: the app's column matcher handles them
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function encodeStoragePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

export type ModelPart =
  | { inline_data: { mime_type: string; data: string } }
  | { file_data: { mime_type: string; file_uri: string } }
  | { text: string };

export function modelRequest(apiUrl: string, apiKey: string, model: string, prompt: string, part: ModelPart) {
  if (!/^[A-Za-z0-9._:/-]{1,80}$/.test(model) || model.includes("..")) throw new PermanentError("bad model name");
  return {
    url: `${apiUrl.replace(/\/+$/, "")}/models/${model}:generateContent`,
    init: {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }, part] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json" },
      }),
    },
  };
}

export function modelText(resp: unknown): string {
  const r = resp as { candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[] };
  const parts = r?.candidates?.[0]?.content?.parts ?? [];
  const text = parts.map((p) => p.text ?? "").join("");
  if (!text) throw new Error(`model returned no text (${r?.candidates?.[0]?.finishReason ?? "no candidates"})`);
  return text;
}

export function timingSafeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export function isAuthorized(header: string | null, secret: string | undefined, serviceKey: string | undefined): boolean {
  const m = (header ?? "").match(/^Bearer\s+(.+)$/i);
  if (!m) return false;
  const token = m[1].trim();
  return (!!secret && secret.length >= 16 && timingSafeEqual(token, secret)) ||
    (!!serviceKey && timingSafeEqual(token, serviceKey));
}

// ---------------------------------------------------------------------------
// server
// ---------------------------------------------------------------------------
export type Env = {
  supabaseUrl: string;
  serviceKey: string;
  secret?: string;
  apiUrl: string;
  apiKey?: string;
  model: string;
  batch: number;
};
type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

async function rpc(env: Env, f: Fetch, name: string, args: Record<string, unknown>): Promise<unknown> {
  const res = await f(`${env.supabaseUrl}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: env.serviceKey,
      Authorization: `Bearer ${env.serviceKey}`,
      "Content-Type": "application/json",
      "Content-Profile": "horsegpt",
      "Accept-Profile": "horsegpt",
    },
    body: JSON.stringify(args),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`${name} failed: ${res.status} ${body.slice(0, 300)}`);
  return body ? JSON.parse(body) : null;
}

async function uploadToFileApi(env: Env, f: Fetch, bytes: Uint8Array, mime: string): Promise<string> {
  const base = env.apiUrl.replace(/\/v1beta\/?$/, "");
  const start = await f(`${base}/upload/v1beta/files`, {
    method: "POST",
    headers: {
      "x-goog-api-key": env.apiKey ?? "",
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(bytes.length),
      "X-Goog-Upload-Header-Content-Type": mime,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: "horsegpt-upload" } }),
  });
  const uploadUrl = start.headers.get("x-goog-upload-url");
  if (!start.ok || !uploadUrl) throw new Error(`file upload start failed: ${start.status}`);
  const done = await f(uploadUrl, {
    method: "POST",
    headers: { "X-Goog-Upload-Command": "upload, finalize", "X-Goog-Upload-Offset": "0" },
    body: bytes as unknown as BodyInit,
  });
  const info = (await done.json()) as { file?: { uri?: string } };
  if (!done.ok || !info.file?.uri) throw new Error(`file upload failed: ${done.status}`);
  return info.file.uri;
}

export async function processOne(env: Env, f: Fetch): Promise<"idle" | "done" | "failed"> {
  const rows = (await rpc(env, f, "extraction_claim_next", { p_worker: "extract-upload" })) as Claim[] | null;
  const job = rows?.[0];
  if (!job) return "idle";
  const started = Date.now();
  try {
    const mode = readMode(job.mime_type, Number(job.size_bytes));
    const model = job.model ?? env.model;
    let result: ExtractionResult;
    if (mode === "skip") {
      result = {
        kind: job.mime_type.startsWith("video/") ? (job.kind_hint ?? "riding_video")
          : job.mime_type.includes("sheet") || job.mime_type.includes("excel") ? "barn_app_export" : (job.kind_hint ?? "other"),
        kind_confidence: null, template_id: null, report_date: null, retake_tip: null, checks: {}, fields: [], tags: [],
      };
    } else {
      if (!env.apiKey) throw new PermanentError("reading model key is not set (GEMINI_API_KEY)");
      const file = await f(`${env.supabaseUrl}/storage/v1/object/records/${encodeStoragePath(job.file_path)}`, {
        headers: { Authorization: `Bearer ${env.serviceKey}`, apikey: env.serviceKey },
      });
      if (file.status === 404 || file.status === 400) throw new PermanentError("file is missing from storage");
      if (!file.ok) throw new Error(`download failed: ${file.status}`);
      const bytes = new Uint8Array(await file.arrayBuffer());
      let part: ModelPart;
      if (mode === "text") part = { text: new TextDecoder().decode(bytes) };
      else if (mode === "inline") part = { inline_data: { mime_type: job.mime_type, data: bytesToBase64(bytes) } };
      else part = { file_data: { mime_type: job.mime_type, file_uri: await uploadToFileApi(env, f, bytes, job.mime_type) } };
      const req = modelRequest(env.apiUrl, env.apiKey, model, buildPrompt(job.templates ?? [], job.kind_hint), part);
      const res = await f(req.url, req.init);
      const body = await res.text();
      if (res.status === 400 || res.status === 404) throw new PermanentError(`model refused the file: ${res.status} ${body.slice(0, 300)}`);
      if (!res.ok) throw new Error(`model call failed: ${res.status} ${body.slice(0, 300)}`);
      result = normalizeResult(parseModelJson(modelText(JSON.parse(body))), job.templates ?? []);
    }
    result.model = mode === "skip" ? undefined : model;
    result.ms = Date.now() - started;
    await rpc(env, f, "extraction_complete", { p_job: job.job_id, p_result: result });
    return "done";
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await rpc(env, f, "extraction_fail", { p_job: job.job_id, p_error: msg.slice(0, 2000), p_retry: !(e instanceof PermanentError) });
    return "failed";
  }
}

export async function handle(req: Request, env: Env, f: Fetch): Promise<Response> {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!isAuthorized(req.headers.get("authorization"), env.secret, env.serviceKey)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const counts = { done: 0, failed: 0 };
  const deadline = Date.now() + 120_000;
  for (let i = 0; i < env.batch && Date.now() < deadline; i++) {
    const r = await processOne(env, f);
    if (r === "idle") break;
    counts[r]++;
  }
  return new Response(JSON.stringify(counts), { headers: { "Content-Type": "application/json" } });
}

type DenoLike = {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
};
const deno = (globalThis as unknown as { Deno?: DenoLike }).Deno;
if (deno && typeof deno.serve === "function") {
  const get = (k: string) => deno.env.get(k);
  const env: Env = {
    supabaseUrl: (get("SUPABASE_URL") ?? "").replace(/\/+$/, ""),
    serviceKey: get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    secret: get("EXTRACT_UPLOAD_SECRET"),
    apiUrl: get("EXTRACT_API_URL") ?? DEFAULT_API_URL,
    apiKey: get("EXTRACT_API_KEY") ?? get("GEMINI_API_KEY"),
    model: get("EXTRACT_MODEL") ?? DEFAULT_MODEL,
    batch: Math.min(10, Math.max(1, Number(get("EXTRACT_BATCH") ?? "3") || 3)),
  };
  deno.serve((req) => handle(req, env, fetch));
}
