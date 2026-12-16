// Vital signs and weight: what is normal for a resting adult horse, and how to chart readings over time.
// Pure, so it runs on the server, in the browser and in unit tests.
//
// The ranges below are the commonly taught resting values for an adult horse (not a foal, not a pony under a
// year, not a horse that just worked). They are a guide for noticing change, not a diagnosis. Horses differ:
// the best number to watch is your own horse's usual number. The wording is ours; read more at the sources.

export type VitalKey = "temp" | "pulse" | "resp" | "weight" | "bcs";

export const VITAL_SOURCES: { label: string; href: string }[] = [
  { label: "American Association of Equine Practitioners (AAEP): horse owner health information", href: "https://aaep.org/horse-owners/" },
  { label: "University of Minnesota Extension: horse health", href: "https://extension.umn.edu/horse-health" },
  { label: "eXtension Horses: horse care and health", href: "https://horses.extension.org/" },
];

type Spec = {
  label: string; short: string; unit: string; low: number | null; high: number | null; min: number; max: number; step: string;
  /** At or beyond these, the words say to call the vet now. */
  urgentLow: number | null; urgentHigh: number | null; decimals: number;
};

export const VITALS: Record<VitalKey, Spec> = {
  temp: { label: "Temperature", short: "Temp", unit: "°F", low: 99, high: 101.5, min: 90, max: 110, step: "0.1", urgentLow: 97, urgentHigh: 103, decimals: 1 },
  pulse: { label: "Pulse", short: "Pulse", unit: "beats a minute", low: 28, high: 44, min: 10, max: 200, step: "1", urgentLow: 20, urgentHigh: 60, decimals: 0 },
  resp: { label: "Breathing", short: "Breaths", unit: "breaths a minute", low: 8, high: 16, min: 2, max: 100, step: "1", urgentLow: 4, urgentHigh: 40, decimals: 0 },
  weight: { label: "Weight", short: "Weight", unit: "lb", low: null, high: null, min: 50, max: 3500, step: "1", urgentLow: null, urgentHigh: null, decimals: 0 },
  bcs: { label: "Body condition score", short: "Body score", unit: "of 9", low: 4, high: 6, min: 1, max: 9, step: "0.5", urgentLow: 2, urgentHigh: 8, decimals: 1 },
};

export const VITAL_KEYS = Object.keys(VITALS) as VitalKey[];

export type VitalStatus = "normal" | "low" | "high" | "urgent" | "none";
export type VitalCheck = { status: VitalStatus; words: string };

const fmt = (n: number, d: number) => (d ? n.toFixed(d) : String(Math.round(n)));

/** Is this reading in the usual range for a resting adult horse? Weight has no range: it returns "none". */
export function checkVital(key: VitalKey, value: number): VitalCheck {
  const s = VITALS[key];
  if (!Number.isFinite(value)) return { status: "none", words: "No reading." };
  if (s.low == null || s.high == null) return { status: "none", words: "Weight has no normal range. Watch how it changes over time." };
  const range = `${fmt(s.low, s.decimals)} to ${fmt(s.high, s.decimals)}`;
  const name = s.label.toLowerCase();
  if (key === "bcs") {
    if (value <= (s.urgentLow ?? 0)) return { status: "urgent", words: `Very thin (${range} is the usual range). Talk to your vet about feeding and health.` };
    if (value >= (s.urgentHigh ?? 9)) return { status: "urgent", words: `Very heavy (${range} is the usual range). Extra weight raises the risk of founder and metabolic trouble: talk to your vet.` };
    if (value < s.low) return { status: "low", words: `A little thin (${range} is the usual range).` };
    if (value > s.high) return { status: "high", words: `A little heavy (${range} is the usual range).` };
    return { status: "normal", words: `In the usual range (${range}).` };
  }
  if (s.urgentHigh != null && value >= s.urgentHigh) return { status: "urgent", words: `Well above normal for ${name} (${range}). Call your vet now.` };
  if (s.urgentLow != null && value <= s.urgentLow) return { status: "urgent", words: `Well below normal for ${name} (${range}). Call your vet now.` };
  if (value > s.high) return { status: "high", words: `A little above normal for ${name} (${range}). Check again in a few minutes, keep an eye on your horse, and call your vet if it stays up.` };
  if (value < s.low) return { status: "low", words: `A little below normal for ${name} (${range}). Check again in a few minutes and call your vet if it stays low.` };
  return { status: "normal", words: `In the usual range (${range}).` };
}

// ---------------------------------------------------------------- units
export const fToC = (f: number) => ((f - 32) * 5) / 9;
export const cToF = (c: number) => (c * 9) / 5 + 32;
export const lbToKg = (lb: number) => lb / 2.2046226218;
export const kgToLb = (kg: number) => kg * 2.2046226218;

/** The temperature a person typed, in °F. A number under 60 is read as °C (a horse is never 60 °F). */
export function tempToF(v: number, unit: "F" | "C" | null = null): number {
  const c = unit === "C" || (unit === null && v < 60);
  return c ? cToF(v) : v;
}

// ---------------------------------------------------------------- readings
/** One saved reading: what a care record's details hold. Always stored in °F and lb. */
export type VitalDetails = { vitals?: true; temp_f?: number; pulse?: number; resp?: number; weight_lb?: number; bcs?: number; note?: string };
export type Reading = { id: string; date: string; temp?: number; pulse?: number; resp?: number; weight?: number; bcs?: number; note?: string };

const num = (v: unknown): number | undefined => {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : undefined;
};

/** A record's details to a reading (null when it has no numbers at all). */
export function toReading(id: string, date: string, d: Record<string, unknown> | null | undefined): Reading | null {
  const x = d ?? {};
  const r: Reading = { id, date, temp: num(x.temp_f), pulse: num(x.pulse), resp: num(x.resp), weight: num(x.weight_lb), bcs: num(x.bcs),
    note: typeof x.note === "string" && x.note ? x.note : undefined };
  return [r.temp, r.pulse, r.resp, r.weight, r.bcs].some((v) => v != null) ? r : null;
}

export type Entered = { temp?: number; tempUnit?: "F" | "C"; pulse?: number; resp?: number; weight?: number; weightUnit?: "lb" | "kg"; bcs?: number; note?: string };
export type EnteredResult = { ok: true; details: VitalDetails } | { ok: false; error: string };

/** Check what was typed and turn it into what we save (°F and lb). At least one number is needed. */
export function readEntered(e: Entered): EnteredResult {
  const d: VitalDetails = { vitals: true };
  const inRange = (key: VitalKey, v: number) => v >= VITALS[key].min && v <= VITALS[key].max;
  if (e.temp != null) {
    const f = Math.round(tempToF(e.temp, e.tempUnit ?? null) * 10) / 10;
    if (!inRange("temp", f)) return { ok: false, error: "That temperature doesn't look right. A horse's is usually between 97 and 106 °F (36 to 41 °C)." };
    d.temp_f = f;
  }
  if (e.pulse != null) {
    if (!inRange("pulse", e.pulse)) return { ok: false, error: "That pulse doesn't look right. Count beats for 15 seconds and multiply by 4." };
    d.pulse = Math.round(e.pulse);
  }
  if (e.resp != null) {
    if (!inRange("resp", e.resp)) return { ok: false, error: "That breathing rate doesn't look right. Count breaths for 15 seconds and multiply by 4." };
    d.resp = Math.round(e.resp);
  }
  if (e.weight != null) {
    const lb = e.weightUnit === "kg" ? kgToLb(e.weight) : e.weight;
    if (!inRange("weight", lb)) return { ok: false, error: "That weight doesn't look right for a horse." };
    d.weight_lb = Math.round(lb * 10) / 10;
  }
  if (e.bcs != null) {
    if (!inRange("bcs", e.bcs)) return { ok: false, error: "Body condition score goes from 1 (very thin) to 9 (very heavy)." };
    d.bcs = Math.round(e.bcs * 2) / 2;
  }
  if (e.note) d.note = e.note.trim().slice(0, 300);
  if (d.temp_f == null && d.pulse == null && d.resp == null && d.weight_lb == null && d.bcs == null)
    return { ok: false, error: "Add at least one number: temperature, pulse, breathing, weight or body score." };
  return { ok: true, details: d };
}

// ---------------------------------------------------------------- charts
export type Point = { date: string; value: number; id: string };

/** One measurement over time, oldest first. */
export function series(readings: Reading[], key: VitalKey): Point[] {
  const pick = (r: Reading) => ({ temp: r.temp, pulse: r.pulse, resp: r.resp, weight: r.weight, bcs: r.bcs })[key];
  return readings.flatMap((r) => { const v = pick(r); return v == null ? [] : [{ date: r.date, value: v, id: r.id }]; })
    .sort((a, b) => a.date.localeCompare(b.date));
}

export type Geometry = {
  width: number; height: number; pad: { l: number; r: number; t: number; b: number };
  yMin: number; yMax: number; points: { x: number; y: number; p: Point }[]; band: { y1: number; y2: number } | null;
  yTicks: { y: number; label: number }[];
};

/** Where to draw each point in an SVG of this size. The y axis always includes the normal range, so the band is visible. */
export function chartGeometry(points: Point[], key: VitalKey, width = 640, height = 220): Geometry {
  const s = VITALS[key];
  const pad = { l: 46, r: 14, t: 14, b: 30 };
  const vals = points.map((p) => p.value);
  let lo = Math.min(...vals, ...(s.low != null ? [s.low] : []));
  let hi = Math.max(...vals, ...(s.high != null ? [s.high] : []));
  if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
  const span = hi - lo || Math.max(1, Math.abs(hi) * 0.1);
  const yMin = lo - span * 0.12;
  const yMax = hi + span * 0.12;
  const y = (v: number) => pad.t + (1 - (v - yMin) / (yMax - yMin)) * (height - pad.t - pad.b);
  const days = points.map((p) => Date.parse(`${p.date}T12:00:00Z`));
  const d0 = Math.min(...days), d1 = Math.max(...days);
  const x = (t: number) => (d1 === d0 ? pad.l + (width - pad.l - pad.r) / 2 : pad.l + ((t - d0) / (d1 - d0)) * (width - pad.l - pad.r));
  const ticks = [0, 1, 2, 3].map((i) => { const v = yMin + ((yMax - yMin) * i) / 3; return { y: y(v), label: Math.round(v * 10) / 10 }; });
  return {
    width, height, pad, yMin, yMax,
    points: points.map((p, i) => ({ x: x(days[i]), y: y(p.value), p })),
    band: s.low != null && s.high != null ? { y1: y(s.high), y2: y(s.low) } : null,
    yTicks: ticks,
  };
}

/** Change between the last two weight readings, in plain words (null with fewer than two). */
export function weightChange(points: Point[]): { lb: number; pct: number; words: string } | null {
  if (points.length < 2) return null;
  const a = points[points.length - 2].value, b = points[points.length - 1].value;
  const lb = Math.round((b - a) * 10) / 10;
  const pct = Math.round(((b - a) / a) * 1000) / 10;
  const big = Math.abs(pct) >= 5;
  const words = lb === 0 ? "No change since the last weigh-in."
    : `${lb > 0 ? "Up" : "Down"} ${Math.abs(lb)} lb (${Math.abs(pct)}%) since the last weigh-in.${big ? " That is a big change: mention it to your vet." : ""}`;
  return { lb, pct, words };
}
