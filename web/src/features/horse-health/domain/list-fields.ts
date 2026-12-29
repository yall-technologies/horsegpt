import { AREAS } from "../../../../lib/areas.ts";
import { CARE_FIELDS } from "../../../../lib/care-fields.ts";
import { CARE_TABS } from "../../../../lib/care-kinds.ts";
import { US_STATES } from "../../../core/config/states.ts";
import type { ListKey } from "./lists";

// The boxes for each kind of line on Admin's health lists, and how what's typed becomes the line's data. Pure, unit-tested in tests/unit/horse-health-lists.test.mjs.
type Choice = readonly (readonly [string, string])[];
export type ListField = { key: string; label: string; hint?: string; required?: boolean } & ({ type: "number"; min: number; max: number; step?: number } | { type: "text" | "long" | "words" | "yes" } | { type: "pick" | "ticks"; choices: Choice });
export type ListInfo = { title: string; about: string; fields: ListField[]; fixed?: boolean };

const num = (key: string, label: string, max: number, o: { hint?: string; required?: boolean; min?: number; step?: number } = {}): ListField => ({ type: "number", key, label, min: o.min ?? 0, max, ...o });
const words = (label: string): ListField => ({ type: "words", key: "match", label, hint: "Every name it goes by, with commas between. Whole words only.", required: true });
const MONTHS = 60, WEEKS = 52, DAYS = 3650, HOURS = 720, DOSES = 1000, TENTH = 0.1, HUNDREDTH = 0.01, WHOLE = 100, READING = 200;

export const LIST_INFO: Record<ListKey, ListInfo> = {
  kind: { title: "Kinds of care", about: "What people can log, the boxes each one asks for, and when the next one is usually due.", fields: [
    { type: "pick", key: "area", label: "Where it belongs", choices: AREAS.map((a) => [a.slug, a.name] as const), required: true },
    { type: "pick", key: "tab", label: "Tab on the horse's page", choices: [["", "No tab"], ...CARE_TABS.map((t) => [t.key, t.label] as const)] },
    num("next_months", "Next one: months later", MONTHS), num("next_weeks", "Next one: weeks later", WEEKS), num("next_days", "Next one: days later", DAYS),
    { type: "ticks", key: "fields", label: "Boxes on the form", choices: Object.entries(CARE_FIELDS).map(([k, f]) => [k, f.label] as const) }] },
  vaccine: { title: "Vaccines", about: "Core and risk-based vaccines and how often each is repeated.", fields: [
    { type: "yes", key: "core", label: "Core: every horse needs it" }, num("booster_months", "Months to the next one", MONTHS, { required: true, min: 1 }), num("short_months", "Shorter gap for some horses, in months", MONTHS),
    { type: "text", key: "short_why", label: "Who needs the shorter gap" }, { type: "long", key: "series", label: "First-time series" }] },
  withdrawal: { title: "Days until clear to compete", about: "The published detection time of each medicine.", fields: [num("days", "Days", DAYS, { required: true, hint: "0 means allowed with no wait. Say since when in the note." }), words("Medicine names"), { type: "text", key: "note", label: "Note" }] },
  medicine: { title: "Named medicine series", about: "Fills in the medicine form from the product label.", fields: [
    { type: "text", key: "drug", label: "Medicine", required: true }, { type: "pick", key: "route", label: "How it's given", choices: [["oral", "By mouth"], ["im", "Shot in the muscle"], ["iv", "Into the vein"], ["sq", "Under the skin"], ["topical", "On the skin"], ["joint", "Into a joint"], ["eye", "In the eye"], ["other", "Other"]] },
    num("dose", "Amount per dose", DOSES * DOSES, { hint: "Leave empty when the label goes by weight.", step: HUNDREDTH }), { type: "text", key: "unit", label: "Unit" }, num("doses", "Doses", DOSES, { required: true, min: 1 }), num("every_hours", "Hours apart", HOURS, { required: true, min: 1 }),
    { type: "long", key: "words", label: "What the label says", required: true }, { type: "long", key: "warning", label: "Warning" }] },
  drug_group: { title: "Medicines that don't mix", about: "Two from the same group at once shows the warning before anything is saved.", fields: [words("Medicine names"), { type: "long", key: "words", label: "The warning", required: true }] },
  vital: { title: "Usual vitals, adult horse at rest", about: "The usual range, and the numbers that say to call the vet now.", fixed: true, fields: [
    num("low", "Usual, from", READING, { step: TENTH }), num("high", "Usual, to", READING, { step: TENTH }), num("urgent_low", "Call the vet at or under", READING, { step: TENTH }), num("urgent_high", "Call the vet at or over", READING, { step: TENTH })] },
  travel_rule: { title: "State rules for horses coming in", about: "What each state asks for. Every line needs its source and the day it was checked.", fields: [
    { type: "pick", key: "state", label: "State", choices: US_STATES.map(([c, n]) => [c, n] as const), required: true }, num("coggins_months", "Coggins good for, in months", MONTHS), num("cvi_days", "Health certificate good for, in days", DAYS), { type: "yes", key: "permit", label: "Needs a permit" }, { type: "long", key: "note", label: "Note" }] },
  body_spot: { title: "Places on the horse", about: "The spots on the injury drawing, counted from the left and from the top.", fields: [num("x", "From the left, out of 100", WHOLE, { required: true, step: TENTH }), num("y", "From the top, out of 100", WHOLE, { required: true, step: TENTH })] },
};

const LONG = 900, SHORT = 200;
type Typed = { get: (k: string) => unknown; getAll: (k: string) => unknown[] };

/** The line's data from the form, or what's wrong. Keys this form doesn't know stay as they were. */
export function readListData(list: ListKey, f: Typed, before: Record<string, unknown> = {}): Record<string, unknown> | string {
  const data: Record<string, unknown> = { ...before };
  for (const field of LIST_INFO[list].fields) {
    const typed = String(f.get(`d_${field.key}`) ?? "").trim();
    if (field.type === "yes") { data[field.key] = typed === "1"; continue; }
    if (field.type === "ticks") { const known = field.choices.map(([k]) => k); data[field.key] = f.getAll(`d_${field.key}`).map(String).filter((k) => known.includes(k)); continue; }
    if (!typed) { if (field.required) return `Fill in "${field.label}".`; data[field.key] = null; continue; }
    if (field.type === "number") {
      const n = Number(typed.replace(",", "."));
      if (!Number.isFinite(n) || n < field.min || n > field.max) return `"${field.label}" should be a number from ${field.min} to ${field.max}.`;
      data[field.key] = n;
    } else if (field.type === "words") {
      const all = [...new Set(typed.split(/[,\n]/).map((w) => w.trim().toLowerCase()).filter(Boolean))];
      if (!all.length) return `Fill in "${field.label}".`;
      data[field.key] = all;
    } else if (field.type === "pick") {
      if (!field.choices.some(([k]) => k === typed)) return `Pick "${field.label}" from the list.`;
      data[field.key] = typed;
    } else data[field.key] = typed.slice(0, field.type === "long" ? LONG : SHORT);
  }
  if (list === "vital") {
    const n = (k: string) => (typeof data[k] === "number" ? (data[k] as number) : null), order = [n("urgent_low"), n("low"), n("high"), n("urgent_high")].filter((x): x is number => x != null);
    if (order.some((x, i) => i > 0 && x < (order[i - 1] ?? x))) return "Those numbers cross. They should go up: call at or under, usual from, usual to, call at or over.";
  }
  if (list === "travel_rule") data.state = String(data.state ?? "").toUpperCase();
  return data;
}

/** A short name for the database from the label: "West Nile" is west_nile. */
export function keyFor(label: string, taken: string[]): string {
  const KEY = 34, base = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^[^a-z]+|_+$/g, "").slice(0, KEY).padEnd(2, "x");
  for (let i = 0; ; i++) { const key = i ? `${base}_${i + 1}` : base; if (!taken.includes(key)) return key; }
}
