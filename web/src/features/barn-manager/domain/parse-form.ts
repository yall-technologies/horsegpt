import { zonedToUtc } from "../../../../lib/care-dates.ts";
import type { FieldSpec, FormSpec, Values } from "./spec.ts";

const HM_LETTERS = "07:30".length;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const HM = /^\d{2}:\d{2}$/;
const WHEN = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/;
const PIN = /^\d{4,8}$/;
const PATH = /^barn\/[0-9a-f-]{36}\/[\w.-]+$/i;
const LAT = 90;
const LNG = 180;
const LAST_DAY = 6;
const CENTS = 100;
export const isId = (s: unknown): s is string => typeof s === "string" && UUID.test(s);

type Read = { ok: true; value: unknown } | { ok: false; message: string };
const good = (value: unknown): Read => ({ ok: true, value });
const bad = (message: string): Read => ({ ok: false, message });
const words = (f: FormData, key: string) => String(f.get(key) ?? "").trim();
const list = (f: FormData, key: string) => f.getAll(key).map((x) => String(x).trim()).filter(Boolean);

function readNumber(s: string, field: FieldSpec): Read {
  const n = Number(s.replace(/[$,\s]/g, ""));
  if (!Number.isFinite(n)) return bad(`${field.label}: type a number.`);
  if (field.kind === "whole" && !Number.isInteger(n)) return bad(`${field.label}: type a whole number.`);
  const min = field.kind === "money" ? 0 : field.min;
  if (min !== undefined && n < min) return bad(`${field.label}: it can't be less than ${min}.`);
  if (field.max !== undefined && n > field.max) return bad(`${field.label}: ${field.max} is the most.`);
  return good(field.kind === "money" ? Math.round(n * CENTS) : n);
}

/** One box as the database wants it. An empty box is null, so clearing a box really clears it. */
function readField(f: FormData, field: FieldSpec, tz: string): Read {
  if (field.kind === "check") return good(f.get(field.key) === "on");
  if (field.kind === "days") return good([...new Set(list(f, field.key).map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= LAST_DAY).sort());
  if (field.kind === "many") {
    const ids = list(f, field.key).filter(isId);
    return field.required && !ids.length ? bad(`${field.label}: pick at least one.`) : good(ids);
  }
  if (field.kind === "photos") return good(list(f, field.key).filter((p) => PATH.test(p)));
  const s = words(f, field.key);
  if (!s) return field.required ? bad(`${field.label}: this one is needed.`) : good(null);
  switch (field.kind) {
    case "number": case "whole": case "money": return readNumber(s, field);
    case "date": return YMD.test(s) ? good(s) : bad(`${field.label}: pick a day.`);
    case "time": return HM.test(s.slice(0, HM_LETTERS)) ? good(s.slice(0, HM_LETTERS)) : bad(`${field.label}: pick a time.`);
    case "when": { const m = WHEN.exec(s); return m ? good(zonedToUtc(m[1] ?? "", m[2] ?? "", tz)) : bad(`${field.label}: pick a day and a time.`); }
    case "file": return PATH.test(s) ? good(s) : bad(`${field.label}: add the file again.`);
    case "pin": return PIN.test(s) ? good(s) : bad("A PIN is 4 to 8 numbers.");
    default: return s.length > (field.max ?? Infinity) ? bad(`${field.label}: ${field.max} letters is the most.`) : good(s);
  }
}

function readSpot(f: FormData): Read {
  const lat = words(f, "lat"), lng = words(f, "lng");
  if (!lat && !lng) return good({ lat: null, lng: null });
  const a = Number(lat), b = Number(lng);
  if (!lat || !lng || !(Math.abs(a) <= LAT) || !(Math.abs(b) <= LNG)) return bad("The spot needs both numbers, or neither.");
  return good({ lat: a, lng: b });
}

/** The whole form as one row, or the first thing that is wrong in plain words. */
export function parseForm(spec: FormSpec, f: FormData, tz: string): { ok: true; values: Values } | { ok: false; message: string } {
  const values: Values = {};
  for (const field of spec.fields) {
    const r = field.kind === "spot" ? readSpot(f) : readField(f, field, tz);
    if (!r.ok) return r;
    if (field.kind === "spot") Object.assign(values, r.value); else values[field.key] = r.value;
  }
  return { ok: true, values: spec.prep ? spec.prep(values) : values };
}

/** The ids a form carries along without showing them ("with.barn_id"), checked before they are used. */
export function carried(f: FormData): Values {
  const out: Values = {};
  for (const [k, v] of f.entries()) if (k.startsWith("with.") && typeof v === "string" && v) out[k.slice("with.".length)] = v;
  return out;
}
