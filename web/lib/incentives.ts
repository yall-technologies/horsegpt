// Pure logic for the stallion directory and incentive screens: reading messy fee text, picking the next
// deadline, turning an eligibility row into plain words, and merging member stallions with registry ones.
// No imports, no server code: unit tested in tests/unit/stallions.test.mjs.

// ---------- Names ----------

/** Same key the backend merges on: upper(name), trimmed, single spaces. */
export function nameKey(s: string | null | undefined): string {
  return String(s ?? "").trim().replace(/\s+/g, " ").toUpperCase();
}

export function stallionHref(name: string) {
  return `/stallions/${encodeURIComponent(nameKey(name))}`;
}

// ---------- Money ----------

/** First dollar amount in messy text: "$1,500" -> 1500, "1500.50 USD" -> 1500.5, "Free" -> 0, "TBA" -> null. */
export function parseAmount(text: string | number | null | undefined): number | null {
  if (text == null) return null;
  if (typeof text === "number") return Number.isFinite(text) ? text : null;
  const t = text.trim();
  if (!t) return null;
  if (/^(free|no (fee|charge)|none|\$?0+(\.0+)?)$/i.test(t)) return 0;
  const m = t.match(/(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?\s*(k\b)?/i);
  if (!m) return null;
  let n = Number((m[1] ?? "").replace(/,/g, "") + (m[2] ?? ""));
  if (m[3]) n *= 1000;
  return Number.isFinite(n) ? n : null;
}

export const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n % 1 ? 2 : 0, minimumFractionDigits: n % 1 ? 2 : 0 });

/** Amount for display: "$1,500" when it reads cleanly, else the program's own words, else null. */
export function amountLabel(text: string | null | undefined): string | null {
  const t = String(text ?? "").trim();
  if (!t) return null;
  const n = parseAmount(t);
  if (n == null) return t.slice(0, 60);
  if (n === 0) return "No fee";
  // Keep ranges and extra words ("$500 late fee", "$1,000-$1,500") as written.
  return /^\$?\s*[\d,]+(\.\d{1,2})?\s*(usd)?$/i.test(t) ? usd(n) : t.slice(0, 60);
}

export const centsLabel = (cents: number | null | undefined) => (cents == null ? null : usd(Math.round(Number(cents)) / 100));

// ---------- Years and dates ----------

/** "2025-26" -> {from:2025,to:2026}; "2019-2026"; "2024"; "2025/2026". */
export function parseYearRange(text: string | number | null | undefined): { from: number; to: number } | null {
  const t = String(text ?? "").trim();
  const m = t.match(/((?:19|20)\d{2})(?:\s*[-–/]\s*((?:19|20)?\d{2}))?/);
  if (!m) return null;
  const from = Number(m[1]);
  if (!m[2]) return { from, to: from };
  const to = m[2].length === 2 ? Number(String(from).slice(0, 2) + m[2]) : Number(m[2]);
  return to >= from ? { from, to } : { from, to: from };
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n: number) => String(n).padStart(2, "0");
const valid = (y: number, m: number, d: number) => {
  if (y < 1950 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 ? `${y}-${pad(m)}-${pad(d)}` : null;
};

/**
 * A due date in messy text -> "YYYY-MM-DD", or null. Reads "2026-02-01", "Feb 1, 2026", "February 1st 2026",
 * "2/1/2026", "02/01/26", and "Feb 1" (year taken from the fee row's year, e.g. "2025-26" -> the first year
 * when the month is Jul-Dec, the second when Jan-Jun).
 */
export function parseDueDate(text: string | null | undefined, rowYear?: string | number | null): string | null {
  const t = String(text ?? "").trim().toLowerCase();
  if (!t) return null;
  let m = t.match(/((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})/);
  if (m) return valid(Number(m[1]), Number(m[2]), Number(m[3]));
  m = t.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/);
  if (m) {
    const y = (m[3] ?? "").length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return valid(y, Number(m[1]), Number(m[2]));
  }
  m = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+((?:19|20)\d{2}))?/);
  if (m) {
    const mon = MONTHS[(m[1] ?? "")] ?? 0;
    const day = Number(m[2]);
    if (m[3]) return valid(Number(m[3]), mon, day);
    const r = parseYearRange(rowYear ?? null);
    if (!r) return null;
    return valid(mon >= 7 || r.from === r.to ? r.from : r.to, mon, day);
  }
  return null;
}

/** Whole days from today to the date (negative when past). Both "YYYY-MM-DD". */
export function daysBetween(todayIso: string, dueIso: string): number {
  const a = Date.UTC(+todayIso.slice(0, 4), +todayIso.slice(5, 7) - 1, +todayIso.slice(8, 10));
  const b = Date.UTC(+dueIso.slice(0, 4), +dueIso.slice(5, 7) - 1, +dueIso.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

export const todayIso = (now: Date = new Date()) => now.toISOString().slice(0, 10);

export function dayLabel(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function daysLeftLabel(days: number) {
  if (days === 0) return "Due today";
  if (days === 1) return "1 day left";
  if (days > 1) return `${days} days left`;
  return days === -1 ? "Passed yesterday" : `Passed ${-days} days ago`;
}

// ---------- Fees and deadlines ----------

export type FeeRow = { year: string | null; item: string | null; amount: string | null; due_date: string | null; detail?: string | null; source_url?: string | null };
export type Deadline<F extends FeeRow = FeeRow> = F & { due: string | null; days: number | null; past: boolean; amountText: string | null; next: boolean };

/** Fees sorted by due date (undated last), each marked past or upcoming, the next upcoming one flagged. */
export function sortFees<F extends FeeRow>(fees: F[], today: string): Deadline<F>[] {
  const out = fees.map((f) => {
    const due = parseDueDate(f.due_date, f.year);
    const days = due ? daysBetween(today, due) : null;
    return { ...f, due, days, past: days != null && days < 0, amountText: amountLabel(f.amount), next: false };
  });
  out.sort((a, b) => (a.due && b.due ? a.due.localeCompare(b.due) : a.due ? -1 : b.due ? 1 : String(a.item ?? "").localeCompare(String(b.item ?? ""))));
  const n = out.find((f) => f.due && !f.past);
  if (n) n.next = true;
  return out;
}

/** The next deadline on or after today. With `prefer`, a matching item wins over an earlier non-matching one. */
export function nextDeadline<F extends FeeRow>(fees: F[], today: string, prefer?: RegExp): Deadline<F> | null {
  const up = sortFees(fees, today).filter((f) => f.due && !f.past);
  if (!up.length) return null;
  return (prefer && up.find((f) => prefer.test(`${f.item ?? ""} ${f.detail ?? ""}`))) || (up[0] ?? null);
}

export const FOAL_NOMINATION = /foal|nominat/i;

// ---------- Eligibility verdicts ----------

export type Verdict = "eligible" | "sire_enrolled" | "not_enrolled";
export type EligibilityRow = {
  program: string; discipline: string | null; sire_enrolled: boolean; sire_years: string[] | null; foal_nominated: boolean;
  nomination_year: string | null; payouts_count: number | null; payouts_total: number | null; verdict: string; note: string | null; source_url: string | null;
};
export type VerdictText = { verdict: Verdict; tone: "ok" | "warn" | "neutral"; title: string; line: string };

export function asVerdict(v: string | null | undefined): Verdict {
  return v === "eligible" || v === "sire_enrolled" ? v : "not_enrolled";
}

/** The sire year that counts for this foal: breeding year (foal year - 1) first, then the foal year, else the latest. */
export function relevantSireYear(years: string[] | null | undefined, foalYear: number | null): string | null {
  const list = (years ?? []).map(String).filter(Boolean);
  if (!list.length) return null;
  if (foalYear) {
    for (const want of [foalYear - 1, foalYear]) {
      const hit = list.find((y) => { const r = parseYearRange(y); return r != null && want >= r.from && want <= r.to; });
      if (hit) return String(want);
    }
  }
  const nums = list.map((y) => parseYearRange(y)?.to ?? 0).filter(Boolean);
  return nums.length ? String(Math.max(...nums)) : (list[list.length - 1] ?? "");
}

/**
 * Plain words for one program's verdict:
 *   "Eligible: sire enrolled for 2023, foal nominated 2024"
 *   "Sire enrolled, foal not nominated yet: next deadline Feb 1, 2026, fee $1,500"
 *   "Not enrolled"
 */
export function verdictText(row: EligibilityRow, foalYear: number | null, next?: { due: string | null; amountText: string | null; item?: string | null } | null): VerdictText {
  const v = asVerdict(row.verdict);
  const sy = relevantSireYear(row.sire_years, foalYear);
  if (v === "eligible") {
    const parts = [sy ? `sire enrolled for ${sy}` : "sire enrolled", row.nomination_year ? `foal nominated ${row.nomination_year}` : "foal nominated"];
    return { verdict: v, tone: "ok", title: "Eligible", line: `Eligible: ${parts.join(", ")}` };
  }
  if (v === "sire_enrolled") {
    const head = sy ? `Sire enrolled for ${sy}, foal not nominated yet` : "Sire enrolled, foal not nominated yet";
    let tail = ": no upcoming deadline listed, check the program";
    if (next?.due) tail = `: next deadline ${dayLabel(next.due)}${next.amountText ? `, fee ${next.amountText}` : ""}`;
    return { verdict: v, tone: "warn", title: "Sire enrolled, foal not nominated", line: head + tail };
  }
  return { verdict: v, tone: "neutral", title: "Not enrolled", line: foalYear ? `Not enrolled: the sire isn't listed for ${foalYear - 1} or ${foalYear}` : "Not enrolled" };
}

/** Year to save on a nomination record: the program's nomination year, else the foal year. */
export function nominationYear(row: Pick<EligibilityRow, "nomination_year">, foalYear: number | null): number | null {
  const r = parseYearRange(row.nomination_year);
  if (r) return r.from;
  return foalYear;
}

export function parseFoalYear(v: string | number | null | undefined, now = new Date()): number | null {
  const n = Number(String(v ?? "").trim());
  return Number.isInteger(n) && n >= 1980 && n <= now.getUTCFullYear() + 1 ? n : null;
}

// ---------- Programs ----------

export type Discipline = "barrel" | "roping" | "both" | "other";
export const DISCIPLINE_LABEL: Record<Discipline, string> = { barrel: "Barrel racing", roping: "Roping", both: "Barrels and roping", other: "Other" };
export const asDiscipline = (d: string | null | undefined): Discipline => (d === "barrel" || d === "roping" || d === "both" ? d : "other");

/** Programs grouped by discipline (barrels, roping, both, other), each group sorted by stallion count. */
export function groupPrograms<P extends { discipline: string | null; program: string; stallion_count: number | null }>(list: P[]) {
  const order: Discipline[] = ["barrel", "roping", "both", "other"];
  return order
    .map((d) => ({ discipline: d, label: DISCIPLINE_LABEL[d], programs: list.filter((p) => asDiscipline(p.discipline) === d)
      .sort((a, b) => Number(b.stallion_count ?? 0) - Number(a.stallion_count ?? 0) || a.program.localeCompare(b.program)) }))
    .filter((g) => g.programs.length > 0);
}

/** URL-safe key for a program when the backend gives no slug. */
export function programSlug(name: string) {
  return name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
}

// ---------- Stallion directory ----------

export const METHODS: Record<string, string> = {
  // Same keys as horsegpt.stallion_details.methods and breedings.method.
  live_cover: "Live cover", ai_on_farm: "AI on the farm", fresh_cooled: "Fresh cooled shipped", frozen: "Frozen",
  embryo_transfer: "Embryo transfer", icsi: "ICSI",
};
export const methodLabel = (m: string) => METHODS[m] ?? m.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

export type MemberStallionLite = { animal_id: string; name: string; fee_cents: number | null; fee_year: number | null; methods: string[] | null; incentives: string[] | null; state: string | null };
export type RegistryStallionLite = { stallion: string; programs: string[] | null; years: string | null; program_count: number | null };
export type StallionCard<M, R> = { key: string; name: string; member: M | null; registry: R | null; programs: string[]; programCount: number; years: string | null };

/** Merge member stallions and registry stallions on upper(name). Members first (they can be booked), then registry. */
export function mergeStallions<M extends MemberStallionLite, R extends RegistryStallionLite>(members: M[], registry: R[]): StallionCard<M, R>[] {
  const out = new Map<string, StallionCard<M, R>>();
  for (const m of members) {
    const key = nameKey(m.name);
    if (!key || out.has(key)) continue;
    const progs = (m.incentives ?? []).filter(Boolean);
    out.set(key, { key, name: key, member: m, registry: null, programs: progs, programCount: progs.length, years: null });
  }
  for (const r of registry) {
    const key = nameKey(r.stallion);
    if (!key) continue;
    const progs = (r.programs ?? []).filter(Boolean);
    const have = out.get(key);
    if (have) {
      if (have.registry) continue;
      const all = [...new Set([...progs, ...have.programs])];
      out.set(key, { ...have, registry: r, programs: all, programCount: Math.max(all.length, Number(r.program_count ?? 0)), years: r.years ?? null });
    } else {
      out.set(key, { key, name: key, member: null, registry: r, programs: progs, programCount: Math.max(progs.length, Number(r.program_count ?? 0)), years: r.years ?? null });
    }
  }
  return [...out.values()];
}

/** Offspring sale stats for a simple bar chart: one bar per year, width relative to the highest median. */
export function priceBars<S extends { year: number; median_price: number | null; sold: number | null }>(rows: S[]) {
  const sorted = [...rows].filter((r) => r.year).sort((a, b) => a.year - b.year);
  const max = Math.max(0, ...sorted.map((r) => Number(r.median_price ?? 0)));
  return sorted.map((r) => ({ ...r, pct: max > 0 && r.median_price ? Math.max(2, Math.round((Number(r.median_price) / max) * 100)) : 0 }));
}

/** Year options for filters: this year back `n` years. */
export function recentYears(n = 8, now = new Date()) {
  const y = now.getUTCFullYear();
  return Array.from({ length: n }, (_, i) => y - i);
}
