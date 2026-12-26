// Barn rounds extras (pure, no database): templates, per-horse items, due times, missed rounds, weekly completion.
// Checklist rows keep their items as jsonb: [{ key, label, perHorse?, due? }]. A per-horse tick is saved under the key
// "<item key>_h<last 12 letters/digits of the horse id>", so the database's own one-tick-per-item rule still holds.
import { addDays, weekday } from "./care-dates.ts";

export type RoundItem = { key: string; label: string; perHorse?: boolean; due?: string };
/** How often a list comes back: on its weekdays, every so many days, or by the month and year from its first day. */
export type Repeat = { every: string; days: number | null; from: string | null };
export type RoundList = { id: string; name: string; timeOfDay: string | null; days: number[]; items: RoundItem[]; active: boolean; barnId: string | null; repeat?: Repeat; inOrder?: boolean };
export type RoundTick = { checklistId: string; itemKey: string; onDate: string; note: string | null; different: boolean; doneBy: string | null; doneAt: string | null };

/** App defaults for "this round is late" (not health numbers; the barn can set its own time on each round). */
export const ROUND_DEFAULT_DUE: Record<string, string> = { morning: "10:00", noon: "14:00", evening: "19:00", night: "22:00" };
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

export type Template = { id: string; name: string; timeOfDay: string; due: string; days: number[]; about: string; items: { label: string; perHorse?: boolean }[] };
export const TEMPLATES: Template[] = [
  { id: "morning", name: "Morning rounds", timeOfDay: "morning", due: "10:00", days: ALL_DAYS, about: "First look at every horse, water, feed, turnout, stalls.",
    items: [{ label: "Look every horse over", perHorse: true }, { label: "Fresh water in every trough" }, { label: "Morning feed" }, { label: "Turn out" }, { label: "Pick stalls" }, { label: "Check fences and gates" }] },
  { id: "night", name: "Night check", timeOfDay: "night", due: "22:00", days: ALL_DAYS, about: "Last look at every horse before lights out.",
    items: [{ label: "Look at every horse", perHorse: true }, { label: "Water full" }, { label: "Hay in every stall" }, { label: "Blankets right for tonight" }, { label: "Doors and latches closed" }, { label: "Lights off, tack room locked" }] },
  { id: "weekend", name: "Weekend extras", timeOfDay: "noon", due: "14:00", days: [0, 6], about: "The bigger jobs that wait for the weekend.",
    items: [{ label: "Scrub water buckets and troughs" }, { label: "Sweep the aisle" }, { label: "Check the first aid kit" }, { label: "Count hay and grain" }, { label: "Clean the tack room" }, { label: "Walk the fence line" }] },
  { id: "show", name: "Show day", timeOfDay: "morning", due: "06:00", days: ALL_DAYS, about: "Loading up and getting out the gate with nothing forgotten.",
    items: [{ label: "Check each horse before loading", perHorse: true }, { label: "Papers and Coggins in the truck" }, { label: "Hay, feed and water from home" }, { label: "Tack and boots packed" }, { label: "First aid kit packed" }, { label: "Trailer hitched and lights checked" }] },
  { id: "foaling", name: "Foaling watch", timeOfDay: "night", due: "22:00", days: ALL_DAYS, about: "For a mare close to foaling. Write down anything you notice.",
    items: [{ label: "Check the mare: udder, tail, restless, sweating", perHorse: true }, { label: "Camera or alarm working" }, { label: "Foaling kit stocked" }, { label: "Clean, deep bedding in the stall" }, { label: "Vet's number on the wall" }, { label: "Write down the time of anything new" }] },
];

/** Keys for items: letters, digits and dashes, short enough to leave room for a horse code (22). Unique within the list. */
export function roundKeys(rows: { label: string; perHorse?: boolean }[], due?: string | null): RoundItem[] {
  const seen = new Set<string>();
  const out: RoundItem[] = [];
  for (const r of rows) {
    const label = r.label.trim().slice(0, 80);
    if (!label) continue;
    const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 18) || "item";
    let key = base, n = 2;
    while (seen.has(key)) key = `${base.slice(0, 16)}-${n++}`;
    seen.add(key);
    out.push({ key, label, ...(r.perHorse ? { perHorse: true } : {}), ...(due ? { due } : {}) });
  }
  return out.slice(0, 60);
}
/** The words field for the edit form: a trailing " *" marks a per-horse item. */
export const toLines = (items: RoundItem[]) => items.map((i) => (i.perHorse ? `${i.label} *` : i.label)).join("\n");
export function fromLines(text: string): { label: string; perHorse: boolean }[] {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => (/\s\*$/.test(l) ? { label: l.replace(/\s\*$/, "").trim(), perHorse: true } : { label: l.replace(/^\*$/, ""), perHorse: false })).filter((x) => x.label);
}

export const horseCode = (id: string) => id.replace(/-/g, "").slice(-12).toLowerCase(); // the random end of the id
export const horseKey = (itemKey: string, horseId: string) => `${itemKey}_h${horseCode(horseId)}`;
export function splitKey(k: string): { item: string; horse: string | null } {
  const m = /^(.+)_h([0-9a-f]{12})$/.exec(k);
  return m ? { item: (m[1] ?? ""), horse: (m[2] ?? "") } : { item: k, horse: null };
}

const MONTHS: Record<string, number> = { monthly: 1, quarterly: 3, yearly: 12 };
const DAY_MS = 86_400_000;
/** Does a list that started on `from` come back on this day? The 31st falls on the last day of a shorter month. */
export function comesBack(r: Repeat, from: string, ymd: string): boolean {
  if (ymd < from) return false;
  if (r.every === "none") return ymd === from;
  if (r.every === "days") return ((Date.parse(ymd) - Date.parse(from)) / DAY_MS) % (r.days ?? 1) === 0;
  const [y0 = 0, m0 = 0, d0 = 0] = from.split("-").map(Number), [y = 0, m = 0, d = 0] = ymd.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return ((y - y0) * 12 + m - m0) % (MONTHS[r.every] ?? 1) === 0 && d === Math.min(d0, last);
}
export const dueOf = (l: Pick<RoundList, "items" | "timeOfDay">): string | null => l.items.find((i) => i.due)?.due ?? (l.timeOfDay ? ROUND_DEFAULT_DUE[l.timeOfDay] ?? null : null);
export const runsOn = (l: Pick<RoundList, "days" | "active" | "repeat">, ymd: string) => l.active && (l.repeat?.from && l.repeat.every !== "daily" ? comesBack(l.repeat, l.repeat.from, ymd) : (l.days.length ? l.days : ALL_DAYS).includes(weekday(ymd)));

export type ItemState = { done: boolean; ticked: number; of: number; problems: string[]; notes: string[] };
/** Is one item done on a day? A per-horse item is done when each horse has its tick (or the whole item was ticked). */
export function itemState(item: RoundItem, ticks: RoundTick[], horseIds: string[]): ItemState {
  const mine = ticks.filter((t) => splitKey(t.itemKey).item === item.key);
  const whole = mine.find((t) => !splitKey(t.itemKey).horse);
  if (!item.perHorse || horseIds.length === 0) return { done: !!whole, ticked: whole ? 1 : 0, of: 1, problems: whole?.different ? ["item"] : [], notes: whole?.note ? [whole.note] : [] };
  const codes = new Set(mine.map((t) => splitKey(t.itemKey).horse).filter(Boolean));
  const ticked = horseIds.filter((h) => codes.has(horseCode(h))).length;
  const bad = mine.filter((t) => t.different && splitKey(t.itemKey).horse);
  return { done: !!whole || ticked === horseIds.length, ticked: whole ? horseIds.length : ticked, of: horseIds.length, problems: bad.map((t) => splitKey(t.itemKey).horse as string), notes: bad.map((t) => t.note).filter(Boolean) as string[] };
}
/** The horses to tick on a list: the same for every list, or worked out for each one. */
export type HorsesFor = string[] | ((l: RoundList) => string[]);
const horsesFor = (h: HorsesFor, l: RoundList) => (typeof h === "function" ? h(l) : h);
export function listProgress(l: RoundList, ticks: RoundTick[], date: string, horseIds: string[]) {
  const day = ticks.filter((t) => t.checklistId === l.id && t.onDate === date);
  const states = l.items.map((i) => itemState(i, day, horseIds));
  return { done: states.filter((s) => s.done).length, total: l.items.length, different: day.some((t) => t.different), states };
}

export type Missed = { id: string; name: string; due: string; left: number; total: number };
const minutes = (hm: string) => { const [h = 0, m] = hm.split(":").map(Number); return h * 60 + (m || 0); };
/** Rounds scheduled today that are past their time and not finished. */
export function missedRounds(lists: RoundList[], ticks: RoundTick[], today: string, nowHm: string, horses: HorsesFor): Missed[] {
  const out: Missed[] = [];
  for (const l of lists) {
    if (!runsOn(l, today) || l.items.length === 0) continue;
    const due = dueOf(l);
    if (!due || minutes(nowHm) <= minutes(due)) continue;
    const p = listProgress(l, ticks, today, horsesFor(horses, l));
    if (p.done < p.total) out.push({ id: l.id, name: l.name, due, left: p.total - p.done, total: p.total });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}

/** Share of scheduled round items done over the 7 full days before today. Days with no round scheduled are skipped. */
export function weeklyCompletion(lists: RoundList[], ticks: RoundTick[], today: string, horses: HorsesFor) {
  const days: { date: string; pct: number | null; done: number; total: number }[] = [];
  let done = 0, total = 0;
  for (let n = 7; n >= 1; n--) {
    const date = addDays(today, -n);
    let d = 0, t = 0;
    for (const l of lists) if (runsOn(l, date)) { const p = listProgress(l, ticks, date, horsesFor(horses, l)); d += p.done; t += p.total; }
    days.push({ date, pct: t ? Math.round((d / t) * 100) : null, done: d, total: t });
    done += d; total += t;
  }
  return { pct: total ? Math.round((done / total) * 100) : null, days, done, total };
}

/** The problem note put on a horse's record. */
export const problemTitle = (round: string, item: string) => `Something's wrong: ${item} (${round})`;
export const PHOTO_MARK = "[photo]";
export const withPhotoFlag = (note: string, photo: boolean) => (photo ? `${PHOTO_MARK} ${note}`.trim() : note).slice(0, 500);
export const hasPhotoFlag = (note: string | null) => !!note && note.startsWith(PHOTO_MARK);
export const plainNote = (note: string | null) => (note ?? "").replace(PHOTO_MARK, "").trim();
