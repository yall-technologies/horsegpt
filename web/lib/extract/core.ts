// Smart uploads: the pure part. What the model must return for each file (zod), the matcher that checks
// what was read against the horse registry and the member's own records, the review questions built from
// that, and the horse page that results once the member says yes.
// No server or framework imports here, so `node --test tests/unit` can load it directly.
import { z } from "zod";

// ---------- What the model returns for one file ----------

const Fact = z.object({
  value: z.string().nullable().describe("Exactly as printed. null when it is not on the page or can't be read."),
  confidence: z.number().min(0).max(1).nullable().describe("0 to 1: how sure the reading is."),
  region: z.string().describe("Where on the page, e.g. 'subject block, left center' or 'page 2 header'."),
  quote: z.string().describe("The exact words read, as printed. Empty when nothing was read."),
});
const Ancestor = z.object({
  path: z.string().regex(/^[SD]{1,3}$/).describe("S = sire, D = dam; SD = sire's dam; up to 3 letters."),
  name: z.string(),
  reg_no: z.string().nullable(),
  year: z.string().nullable().describe("Foal year as printed, e.g. '1991'. Keep placeholder years such as '1901'."),
  confidence: z.number().min(0).max(1).nullable(),
  region: z.string(),
});
const Person = z.object({
  name: z.string().describe("Person or business name as printed. Never an address, phone or email."),
  role: z.enum(["breeder", "owner", "rider", "producer"]),
  years: z.string().nullable().describe("e.g. '2015-2017' when the report gives years."),
  confidence: z.number().min(0).max(1).nullable(),
  region: z.string(),
});
const Placing = z.object({
  date: z.string().describe("As printed, e.g. '12/07/15'."),
  show: z.string(),
  round: z.string().nullable().describe("F finals, G1/G2 go-rounds, etc."),
  place: z.number().int().nullable(),
  tie: z.boolean(),
  money: z.number().nullable(),
  code: z.string().nullable().describe("Event code, e.g. BROP4D."),
  restricts: z.string().nullable(),
  owner: z.string().nullable(),
  rider: z.string().nullable(),
  time: z.string().nullable().describe("Run time exactly as printed (2 or 3 decimals), or null."),
});

export const FileReadSchema = z.object({
  document_kind: z.enum(["registration_paper", "earnings_report", "show_record", "results_sheet", "health_paper", "horse_photo", "run_video", "other"]),
  document_title: z.string().describe("Plain name of the document, e.g. 'AQHA Certificate of Registration'."),
  report_date: z.string().nullable().describe("Date the report was run or issued, if printed."),
  readable: z.boolean().describe("false when the photo is too blurry, dark or cut off to read."),
  retake_tip: z.string().nullable(),
  horse: z.object({
    name: Fact, reg_no: Fact, breed: Fact, color: Fact, sex: Fact, foal_date: Fact, foaled_in: Fact, conception: Fact,
  }).describe("The horse this document is about."),
  ancestors: z.array(Ancestor),
  people: z.array(Person),
  earnings_by_year: z.array(z.object({ year: z.string(), amount: z.number() })),
  earnings_total: z.number().nullable().describe("Lifetime or report total as printed."),
  placings: z.array(Placing),
});
export type FileRead = z.infer<typeof FileReadSchema>;
export type FactRead = z.infer<typeof Fact>;
export type PlacingRead = z.infer<typeof Placing>;

export const EXTRACT_SYSTEM = `You read horse papers for HorseGPT. Fill the schema from this one file only.
Rules: copy names, numbers and dates exactly as printed. Anything you cannot read is null (never guess).
Give every value a confidence from 0 to 1 and the place on the page you read it.
Pedigree paths: S sire, D dam, SS sire's sire, SD sire's dam, DS dam's sire, DD dam's dam, then 3 letters for great-grandparents.
For earnings reports, list every placing row and the totals as printed.
People: names only. Never copy street addresses, phone numbers, emails, card or bank numbers.
Owner and breeder: only a name printed AS the owner or breeder (e.g. "Owner:", "Recorded owner", "Bred by", "Breeder").
A contact, manager, agent, standing-at or "call ..." name on an ad, flyer or sale page is NOT the owner: leave it out.
If the photo is blurry, cut off or dark, set readable false and give a short retake tip.`;

export type FileInfo = { name: string; kind: "photo" | "pdf" | "video" | "sheet" | "other"; size: number; pages?: number | null; path?: string | null };
export type Extraction = { file: FileInfo; read: FileRead };

// ---------- Privacy ----------

const PHONE = /(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b/g;
const STREET = /\b\d{1,6}\s+(?:[NSEW]\.?\s+)?(?:[A-Za-z0-9.']+\s+){0,4}(?:St|Street|Rd|Road|Ave|Avenue|Ln|Lane|Dr|Drive|Hwy|Highway|Blvd|Boulevard|Ct|Court|Way|Trl|Trail|Pkwy|Cir|Circle|Pl|Place)\b\.?/gi;
const POBOX = /\b(?:P\.?\s?O\.?\s?)?Box\s+\d+\b/gi;
const EMAIL = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g;
const CARD = /\b(?:\d[ -]?){13,19}\b/g;

// Takes personal street addresses, phone numbers, emails and card numbers out of text read from a paper.
export function maskPrivate(text: string): string {
  return text
    .replace(EMAIL, "[email hidden]")
    .replace(CARD, (m) => (m.replace(/\D/g, "").length >= 13 ? "[number hidden]" : m))
    .replace(PHONE, "[phone hidden]")
    .replace(POBOX, "[address hidden]")
    .replace(STREET, "[address hidden]");
}

function maskRead(read: FileRead): FileRead {
  const f = (x: FactRead): FactRead => ({ ...x, value: x.value == null ? null : maskPrivate(x.value), quote: maskPrivate(x.quote) });
  const h = read.horse;
  return {
    ...read,
    horse: { name: f(h.name), reg_no: f(h.reg_no), breed: f(h.breed), color: f(h.color), sex: f(h.sex), foal_date: f(h.foal_date), foaled_in: f(h.foaled_in), conception: f(h.conception) },
    people: read.people.map((p) => ({ ...p, name: maskPrivate(p.name) })),
  };
}

// Validates and cleans a model's answer for one file. Returns null when it doesn't fit the schema.
// ---------- Long PDFs (multi-page Equi-Stat reports) ----------

/** Cuts a long PDF's text into pieces of about `size` characters, at line breaks, so each piece is read on its own. */
export function textChunks(text: string, size = 24_000): string[] {
  const out: string[] = [];
  let rest = text.trim();
  while (rest.length > size) {
    let cut = rest.lastIndexOf("\n", size);
    if (cut < size * 0.5) cut = size;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/** Joins the reads of a long PDF's pieces into one: the first value found for each horse fact, every ancestor,
 *  person and yearly total once, every placing row in page order (pieces don't overlap), the printed total. */
export function mergeReads(parts: FileRead[]): FileRead | null {
  const ok = parts.filter((p) => p.readable);
  if (!ok.length) return parts[0] ?? null;
  const first = ok[0];
  const horse = { ...first.horse };
  for (const k of Object.keys(horse) as (keyof FileRead["horse"])[]) {
    if (horse[k].value == null) { const hit = ok.find((p) => p.horse[k].value != null); if (hit) horse[k] = hit.horse[k]; }
  }
  const uniq = <T,>(rows: T[], key: (r: T) => string) => { const seen = new Set<string>(); return rows.filter((r) => { const k = key(r); if (seen.has(k)) return false; seen.add(k); return true; }); };
  return {
    ...first,
    report_date: ok.find((p) => p.report_date)?.report_date ?? null,
    horse,
    ancestors: uniq(ok.flatMap((p) => p.ancestors), (a) => `${a.path}|${a.name.toLowerCase()}`),
    people: uniq(ok.flatMap((p) => p.people), (x) => `${x.role}|${x.name.toLowerCase()}`),
    earnings_by_year: uniq(ok.flatMap((p) => p.earnings_by_year), (e) => e.year),
    earnings_total: ok.map((p) => p.earnings_total).filter((x): x is number => x != null).pop() ?? null,
    placings: ok.flatMap((p) => p.placings),
  };
}

// Reading models often send a near miss: a missing list, a confidence of 95 instead of 0.95, a kind not on the list, one bad
// placing row. This fixes the shape only (never the words read): fills what is missing as "not read", keeps the rows that
// fit and drops the ones that don't, so one stray field doesn't throw away a whole photo.
export function repairFileRead(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const o = raw as Record<string, unknown>;
  if (!("horse" in o) && !("document_title" in o) && !("placings" in o)) return raw; // nothing read at all: not a near miss
  const str = (v: unknown) => (typeof v === "string" ? v : v == null ? null : String(v));
  const conf = (v: unknown) => { const n = typeof v === "string" ? Number(v) : v; if (typeof n !== "number" || !Number.isFinite(n)) return null; const x = n > 1 && n <= 100 ? n / 100 : n; return x >= 0 && x <= 1 ? x : null; };
  const fact = (v: unknown) => {
    if (typeof v === "string" || typeof v === "number") return { value: String(v), confidence: null, region: "", quote: String(v) };
    const f = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    return { value: str(f.value), confidence: conf(f.confidence), region: str(f.region) ?? "", quote: str(f.quote) ?? "" };
  };
  const list = <T extends z.ZodType>(v: unknown, schema: T, fix: (x: Record<string, unknown>) => unknown) =>
    (Array.isArray(v) ? v : []).flatMap((x) => { const r = schema.safeParse(x && typeof x === "object" ? fix(x as Record<string, unknown>) : x); return r.success ? [r.data] : []; });
  const kinds = FileReadSchema.shape.document_kind.options as readonly string[];
  const h = (o.horse && typeof o.horse === "object" ? o.horse : {}) as Record<string, unknown>;
  const num = (v: unknown) => { const n = typeof v === "string" ? Number(v.replace(/[$,]/g, "")) : v; return typeof n === "number" && Number.isFinite(n) ? n : null; };
  return {
    document_kind: kinds.includes(String(o.document_kind)) ? o.document_kind : "other",
    document_title: str(o.document_title) ?? "",
    report_date: str(o.report_date),
    readable: typeof o.readable === "boolean" ? o.readable : true,
    retake_tip: str(o.retake_tip),
    horse: Object.fromEntries(["name", "reg_no", "breed", "color", "sex", "foal_date", "foaled_in", "conception"].map((k) => [k, fact(h[k])])),
    ancestors: list(o.ancestors, Ancestor, (a) => ({ ...a, confidence: conf(a.confidence), region: str(a.region) ?? "", reg_no: str(a.reg_no), year: str(a.year) })),
    people: list(o.people, Person, (p) => ({ ...p, role: typeof p.role === "string" ? p.role.toLowerCase() : p.role, confidence: conf(p.confidence), region: str(p.region) ?? "", years: str(p.years) })),
    earnings_by_year: list(o.earnings_by_year, z.object({ year: z.string(), amount: z.number() }), (e) => ({ year: str(e.year), amount: num(e.amount) })),
    earnings_total: num(o.earnings_total),
    placings: list(o.placings, Placing, (p) => ({
      ...p, date: str(p.date), show: str(p.show), round: str(p.round), place: num(p.place), tie: p.tie === true, money: num(p.money),
      code: str(p.code), restricts: str(p.restricts), owner: str(p.owner), rider: str(p.rider), time: str(p.time),
    })),
  };
}

export function parseFileRead(raw: unknown): FileRead | null {
  const r = FileReadSchema.safeParse(raw);
  if (!r.success) { const fixed = FileReadSchema.safeParse(repairFileRead(raw)); return fixed.success ? maskRead(fixed.data) : null; }
  return r.success ? maskRead(r.data) : null;
}

// ---------- Names, dates, money ----------

export function normName(s: string): string {
  return s.toUpperCase().replace(/\s+\d{2}IBR\b/, "").replace(/[^A-Z0-9 ]/g, "").replace(/\s+/g, " ").trim();
}
// "LIEBLONG, BRAD" -> "Brad Lieblong"; "CLAY PECK" -> "Clay Peck".
export function personName(s: string): string {
  const flipped = /,/.test(s) ? s.split(",").map((x) => x.trim()).reverse().join(" ") : s;
  return flipped.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\s+/g, " ").trim();
}
function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
export const money = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const dollars = (n: number) => `$${money(n)}`;
const cents = (n: number) => Math.round(n * 100);

// "12/07/15" or "2019-04-07" -> ISO date. Two-digit years are 19xx above 50.
export function isoDate(s: string | null | undefined): string | null {
  if (!s) return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s.trim());
  if (m) {
    const y = m[3].length === 2 ? (Number(m[3]) > 50 ? `19${m[3]}` : `20${m[3]}`) : m[3];
    return `${y}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 10);
}
// A paper or ad that prints only the year ("2019 BAY AQHA STALLION") shows "2019", never a made-up "January 1, 2019".
export function foaledText(raw: string | null | undefined, iso: string | null): string {
  const y = /^\s*(\d{4})\s*$/.exec(raw ?? "");
  return y ? y[1] : longDate(iso);
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function longDate(iso: string | null): string {
  if (!iso) return "UNKNOWN";
  const [y, mo, d] = iso.split("-").map(Number);
  return `${MONTHS[mo - 1]} ${d}, ${y}`;
}
export function shortDate(iso: string | null): string {
  if (!iso) return "Date unknown";
  const [y, mo, d] = iso.split("-").map(Number);
  return `${MONTHS[mo - 1].slice(0, 3)} ${d}, ${y}`;
}
const yearOf = (s: string | null | undefined) => (s && /(\d{4})/.exec(s)?.[1]) || null;
const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10 < 4 ? n % 10 : 0]}`;
export { ordinal };
const pct = (c: number | null | undefined) => (c == null ? null : Math.round(c * 100));
const isIbrPlaceholder = (a: { name: string; year: string | null }) => /\d{2}IBR\b/.test(a.name) && a.year === "1901";

// ---------- Earnings math ----------

export type EarningsCheck = { rows: number; sum: number; printed: number | null; matches: boolean | null };
export function checkEarnings(read: FileRead): EarningsCheck {
  const sum = read.placings.reduce((t, p) => t + cents(p.money ?? 0), 0) / 100;
  const printed = read.earnings_total;
  return { rows: read.placings.length, sum, printed, matches: printed == null ? null : cents(printed) === cents(sum) };
}

export type EarningsYear = { year: string; owners: string[]; riders: string[]; placings: number; earnings: number };
export function earningsByYear(placings: PlacingRead[]): EarningsYear[] {
  const by = new Map<string, EarningsYear>();
  for (const p of placings) {
    const y = yearOf(isoDate(p.date)) ?? "Unknown";
    const row = by.get(y) ?? { year: y, owners: [], riders: [], placings: 0, earnings: 0 };
    if (p.owner && !row.owners.includes(personName(p.owner))) row.owners.push(personName(p.owner));
    if (p.rider && !row.riders.includes(personName(p.rider))) row.riders.push(personName(p.rider));
    row.placings += 1;
    row.earnings = (cents(row.earnings) + cents(p.money ?? 0)) / 100;
    by.set(y, row);
  }
  return [...by.values()].sort((a, b) => a.year.localeCompare(b.year));
}

// ---------- Matching ----------

export type RegistryHit = { horse_id: string; name: string; foaled: string | null; reg_no: string | null; sex?: string | null; color?: string | null; breed?: string | null };
export type RegistryFoal = { horse_id: string; name: string; foaled: string | null };
export type ExistingRecord = { id: string; kind: "horse" | "person"; name: string; reg_no?: string | null };
export type ExistingResult = {
  id: string; horse_name: string | null; rider: string | null; owner?: string | null; event: string; place_name?: string | null;
  date: string | null; place: number | null; money: number | null; producer?: string | null; source: string; class_name?: string | null;
  time?: string | null; division?: string | null; has_pedigree: boolean;
};
export type MatchContext = {
  hits: Record<string, RegistryHit[]>; // registry search results keyed by normName(name)
  foals: Record<string, RegistryFoal[]>; // registry offspring keyed by normName(parent)
  records: ExistingRecord[]; // the member's own HorseGPT records
  results: ExistingResult[]; // results already in our data for the horses involved
  ancestorYears?: Record<string, string>; // foal years the registry lists for ancestors with no page (keyed by normName)
  registryDown?: boolean;
};

export type Match = {
  status: "linked" | "new" | "maybe";
  confidence: number;
  ids: string[];
  recordId?: string | null;
  duplicates: number;
  registryName?: string;
  registryYear?: string | null;
  registryColor?: string | null;
  registrySex?: string | null;
  conflict?: string;
};

// Matches one horse read from a paper. Order: member's own record by number, registry by number,
// registry by name plus foal year, then close spellings. Never merges on a guess: a name-only hit is "maybe".
export function matchHorse(h: { name: string; reg_no?: string | null; year?: string | null }, ctx: MatchContext): Match {
  const key = normName(h.name);
  const own = ctx.records.find((r) => r.kind === "horse" && ((h.reg_no && r.reg_no === h.reg_no) || normName(r.name) === key));
  const hits = ctx.hits[key] ?? []; // registry search results for this name (may include close spellings)
  const byNo = h.reg_no ? hits.filter((x) => x.reg_no === h.reg_no) : [];
  const sameName = hits.filter((x) => normName(x.name) === key);
  const year = h.year && h.year !== "1901" ? h.year : null;
  const sameYear = year ? sameName.filter((x) => yearOf(x.foaled) === year) : [];
  const pick = byNo.length ? byNo : sameYear.length ? sameYear : sameName;
  const base = (list: RegistryHit[], status: Match["status"], confidence: number): Match => ({
    status, confidence, ids: list.map((x) => x.horse_id), recordId: own?.id ?? null, duplicates: Math.max(0, list.length - 1),
    registryName: list[0]?.name, registryYear: yearOf(list[0]?.foaled), registryColor: list[0]?.color ?? null, registrySex: list[0]?.sex ?? null,
  });
  if (pick.length) {
    const m = base(pick, "linked", byNo.length ? 0.99 : sameYear.length ? 0.96 : year ? 0.9 : 0.93);
    const ry = yearOf(pick[0].foaled);
    if (year && ry && ry !== year) m.conflict = `foal year: paper ${year}, registry ${ry}`;
    else if (normName(pick[0].name) !== key) m.conflict = `spelling: paper ${key}, registry ${normName(pick[0].name)}`;
    return m;
  }
  // Close spelling (one letter off) at the same foal year: linked, with the spelling asked about.
  const close = hits.filter((x) => key.length >= 6 && editDistance(normName(x.name), key) === 1 && (!year || !x.foaled || yearOf(x.foaled) === year));
  if (close.length) return { ...base(close, "linked", 0.9), conflict: `spelling: paper ${key}, registry ${normName(close[0].name)}` };
  if (own) return { status: "linked", confidence: 0.95, ids: [], recordId: own.id, duplicates: 0 };
  return { status: "new", confidence: 1, ids: [], recordId: null, duplicates: 0 };
}

// A placing from a report that is already in our results (same day and same money) is not added twice.
export function sameResult(p: PlacingRead, r: ExistingResult): boolean {
  const d = isoDate(p.date);
  if (!d || !r.date || p.money == null || r.money == null) return false;
  const days = Math.abs(Date.parse(d) - Date.parse(r.date)) / 86_400_000;
  return days <= 1 && cents(p.money) === cents(r.money);
}

// ---------- Review questions ----------

export type SourceKind = "paper" | "report" | "registry" | "upload" | "confirmed" | "web";
export type SourceTag = { kind: SourceKind; label: string };
export const SOURCE: Record<SourceKind, SourceTag> = {
  paper: { kind: "paper", label: "From registration paper" },
  report: { kind: "report", label: "From Equistat PDF" },
  registry: { kind: "registry", label: "Registry data" },
  upload: { kind: "upload", label: "From your upload" },
  confirmed: { kind: "confirmed", label: "You confirmed" },
  web: { kind: "web", label: "From the web" },
};
function sourceFor(e: Extraction): SourceTag {
  if (e.read.document_kind === "registration_paper") return SOURCE.paper;
  if (e.read.document_kind === "earnings_report")
    return /equi-?stat/i.test(e.read.document_title) ? SOURCE.report : { kind: "report", label: "From earnings report" };
  return SOURCE.upload;
}

export type StepFact = { label: string; value: string; confidence: number | null };
export type Answer = { id: string; label: string; primary?: boolean };
export type Step = {
  id: string;
  kind: "confirm-horse" | "link-dam" | "sire" | "people" | "results" | "possible" | "conflicts" | "retake";
  title: string;
  sources: SourceTag[];
  text?: string; // **bold** marks names
  facts?: StepFact[];
  quote?: { label: string; text: string };
  confidence?: number | null;
  note?: string;
  stats?: { n: string; text: string }[];
  rows?: { date: string; show: string; place: string; money: string; rider: string; dup: boolean }[];
  answers: Answer[];
};
export type Line = { strong: string; rest: string };
export type Proposal = {
  version: 1;
  subject: string;
  intro: string;
  checked: string;
  files: FileInfo[];
  steps: Step[];
  adds: { creates: Line[]; links: Line[]; duplicates: Line[]; files: Line[] };
  counts: { creates: number; links: number; duplicates: number };
  conflicts: string[];
  pending: string | null;
  draft: HorseRecordData;
  reportResults: ResultRow[]; // rows from an earnings report, saved when the member says Add all
  possible: Record<string, ResultRow>; // step id -> the result it asks about
};

// ---------- The horse page that results ----------

export type RecordFact = { label: string; value: string; source: SourceTag; quote?: string | null; confidence?: number | null };
export type PedNode = { path: string; name: string; detail: string; status: "new" | "linked" | "skipped" | "unknown"; regNo: string | null; year: string | null };
export type PersonLine = { name: string; role: string; linked: boolean; source: SourceTag };
export type ResultRow = {
  id: string; date: string | null; event: string; city?: string | null; producer?: string | null; className?: string | null;
  place: number | null; tie?: boolean; money: number | null; rider: string | null; time?: string | null; division?: string | null;
  source: SourceTag; status: "official" | "unofficial" | "from-upload" | "added-by-rider" | "confirmed"; note?: string | null;
};
export type MediaTag = { kind: "horse" | "event" | "rider" | "breeder"; label: string };
export type MediaItem = { id: string; title: string; kind: "photo" | "pdf" | "video" | "other"; path: string | null; tags: MediaTag[] };
export type OffspringGroup = { title: string; source: SourceTag; note: string; items: { name: string; detail: string; money: number | null }[] };
export type HorseRecordData = {
  name: string;
  sex: string | null;
  sources: SourceTag[];
  facts: RecordFact[];
  pedigree: PedNode[];
  pedigreeSource: SourceTag | null;
  conflictsNote: string | null;
  people: PersonLine[];
  results: ResultRow[];
  earnings: null | {
    horse: string; relation: string; source: SourceTag; total: number; placings: number; years: string; reportDate: string | null;
    best: string | null; rows: EarningsYear[]; note: string | null;
  };
  laterResults: ResultRow[];
  question: null | { id: string; text: string };
  offspring: OffspringGroup[];
  media: MediaItem[];
  summary: { uploads: number; creates: number; links: number; duplicates: number; pending: string | null } | null;
};

const SEX_WORD: Record<string, { pron: string; obj: string }> = {
  stallion: { pron: "he", obj: "him" }, gelding: { pron: "he", obj: "him" }, colt: { pron: "he", obj: "him" },
  mare: { pron: "she", obj: "her" }, filly: { pron: "she", obj: "her" },
};
function pronouns(sex: string | null) {
  return SEX_WORD[(sex ?? "").toLowerCase()] ?? { pron: "it", obj: "it" };
}
const v = (f: FactRead) => (f.value && f.value.trim()) || null;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const listNames = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

// Builds the review (questions with tap answers) and the draft horse page from what was read and matched.
// Nothing here writes anything: the member's answers decide what is saved (applyDecisions).
export function buildProposal(extractions: Extraction[], ctx: MatchContext): Proposal {
  const paper = extractions.find((e) => e.read.document_kind === "registration_paper") ?? extractions.find((e) => v(e.read.horse.name));
  const files = extractions.map((e) => e.file);
  const steps: Step[] = [];
  const creates: Line[] = [];
  const links: Line[] = [];
  const duplicates: Line[] = [];
  const conflicts: string[] = [];

  for (const e of extractions) {
    if (!e.read.readable)
      steps.push({ id: `retake-${e.file.name}`, kind: "retake", title: e.read.document_title === "Empty PDF" ? `${e.file.name} looks empty` : `I couldn't read ${e.file.name}`, sources: [SOURCE.upload],
        text: e.read.retake_tip ?? "Lay the paper flat in good light and fill the screen, then add the photo again.", answers: [{ id: "ok", label: "OK", primary: true }] });
  }
  const subjectE = paper && v(paper.read.horse.name) ? paper : null;
  const empty: HorseRecordData = { name: "", sex: null, sources: [], facts: [], pedigree: [], pedigreeSource: null, conflictsNote: null, people: [], results: [], earnings: null, laterResults: [], question: null, offspring: [], media: [], summary: null };
  if (!subjectE) {
    const media = extractions.every((e) => e.file.kind === "video" || e.file.kind === "photo");
    // Count every file kept, read or not, and name any the reader couldn't open, so "saved 1" never hides the other two.
    const n = extractions.length;
    const saved = n === 1 ? "I saved the file" : `I saved all ${plural(n, "file")}`;
    const isEmpty = (e: Extraction) => !e.read.readable && e.read.document_title === "Empty PDF"; // see emptyPdfRead
    const unreadable = extractions.filter((e) => !e.read.readable && !isEmpty(e)).map((e) => e.file.name);
    const emptyOnes = extractions.filter(isEmpty).map((e) => e.file.name);
    const notRead = (unreadable.length ? ` I couldn't read ${unreadable.join(", ")} yet, so ${unreadable.length === 1 ? "it's" : "they're"} kept without details.` : "")
      + (emptyOnes.length ? ` ${listNames(emptyOnes)} ${emptyOnes.length === 1 ? "looks" : "look"} empty (no words or pictures), so check ${emptyOnes.length === 1 ? "it's" : "they're"} the right file.` : "");
    return { version: 1, subject: "",
      intro: media ? `${saved}.${notRead} Tell me which horse ${n === 1 ? "it's" : "they're"} for, and the event or rider if there is one, and I'll tag them.`
        : `${saved}, but I couldn't find a horse's name on ${n === 1 ? "it" : "them"}.${notRead} Which horse ${n === 1 ? "is it" : "are they"} for? Type the name below.`,
      checked: "Read the files", files, steps, adds: { creates, links, duplicates, files: [] }, counts: { creates: 0, links: 0, duplicates: 0 },
      conflicts, pending: null, draft: empty, reportResults: [], possible: {} };
  }
  const h = subjectE.read.horse;
  const name = v(h.name)!;
  const src = sourceFor(subjectE);
  const sex = v(h.sex);
  const { pron, obj } = pronouns(sex);
  const foalIso = isoDate(v(h.foal_date));
  const subjectMatch = matchHorse({ name, reg_no: v(h.reg_no), year: yearOf(foalIso) }, ctx);
  const regLabel = /AQHA/i.test(subjectE.read.document_title) ? "AQHA number" : "Registration number";
  const reg = v(h.reg_no);

  // 1. Is this the horse?
  const colorSex = [v(h.color), sex?.toLowerCase()].filter(Boolean).join(" ");
  const facts: StepFact[] = [
    { label: "Registered name", value: name, confidence: h.name.confidence },
    { label: regLabel, value: reg ?? "UNKNOWN", confidence: h.reg_no.confidence },
    { label: "Foaled", value: foaledText(v(h.foal_date), foalIso), confidence: h.foal_date.confidence },
    { label: "Color and sex", value: colorSex ? cap(colorSex) : "UNKNOWN", confidence: colorSex ? Math.min(h.color.confidence ?? 1, h.sex.confidence ?? 1) : null },
    { label: "Foaled in", value: v(h.foaled_in) ?? "UNKNOWN", confidence: h.foaled_in.confidence },
    { label: "Bred by", value: v(h.conception) ? conceptionShort(v(h.conception)!, true) : "UNKNOWN", confidence: h.conception.confidence },
  ];
  const nameBlock = [h.name.quote || name, [h.foal_date.quote, h.color.quote, h.sex.quote].filter(Boolean).join("  "), h.reg_no.quote].filter(Boolean).join("\n");
  const subjectStep: Step = {
    id: "horse", kind: "confirm-horse", title: "Is this the horse?", sources: [src], facts,
    quote: { label: `${src === SOURCE.paper ? "Registration paper" : subjectE.file.name}, name block`, text: nameBlock },
    answers: [{ id: "yes", label: `Yes, that's ${obj}`, primary: true }, { id: "no", label: "No, different horse" }],
  };
  if (subjectMatch.status === "linked" && subjectMatch.ids.length)
    subjectStep.note = `Already in the registry${subjectMatch.duplicates ? `, listed ${subjectMatch.duplicates + 1} times. I'll merge those into one page` : ""}.`;
  steps.push(subjectStep);
  if (subjectMatch.status === "new") creates.push({ strong: name, rest: `horse${reg ? `, ${/AQHA/i.test(subjectE.read.document_title) ? "AQHA " : ""}${reg}` : ""}` });
  else links.push({ strong: name, rest: "already in the registry" });

  // Pedigree from the paper, each ancestor matched.
  const order = (x: string) => x.replace(/S/g, "0").replace(/D/g, "1");
  const anc = [...subjectE.read.ancestors].sort((a, b) => a.path.length - b.path.length || order(a.path).localeCompare(order(b.path)));
  const pedMatches = new Map<string, Match>();
  for (const a of anc) pedMatches.set(a.path, matchHorse({ name: a.name, reg_no: a.reg_no, year: a.year }, ctx));
  const sire = anc.find((a) => a.path === "S");
  const dam = anc.find((a) => a.path === "D");
  const report = extractions.find((e) => e !== subjectE && e.read.document_kind === "earnings_report" && v(e.read.horse.name));
  const reportName = report ? v(report.read.horse.name)! : null;
  const reportIsDam = Boolean(dam && reportName && normName(reportName) === normName(dam.name));
  const reportSrc = report ? sourceFor(report) : null;

  // 2. Dam
  if (dam) {
    const m = pedMatches.get("D")!;
    const rp = report?.read;
    const parentsAgree = reportIsDam && rp ? ["S", "D"].filter((p) => {
      const mine = anc.find((a) => a.path === `D${p}`);
      const theirs = rp.ancestors.find((a) => a.path === p);
      return mine && theirs && normName(mine.name) === normName(theirs.name);
    }).length : 0;
    const desc = [dam.year ?? m.registryYear, m.registryColor?.toLowerCase(), m.registrySex?.toLowerCase() ?? "mare"].filter(Boolean).join(" ");
    const damSire = anc.find((a) => a.path === "DS");
    if (m.status === "linked") {
      steps.push({
        id: "dam", kind: "link-dam", title: `${pron === "it" ? "Its" : pron === "he" ? "His" : "Her"} dam is already here`,
        sources: [SOURCE.registry, ...(reportIsDam && reportSrc ? [reportSrc] : [])],
        text: `**${dam.name}**, ${desc}${damSire ? ` by ${damSire.name}` : ""}.${reportIsDam ? ` Same mare as the ${reportSrc!.label.replace(/^From /, "")}${parentsAgree >= 2 ? ": sire and dam both match" : ""}.` : ""}`,
        confidence: reportIsDam && parentsAgree >= 2 ? 0.98 : m.confidence,
        quote: reportIsDam && rp ? { label: `${report!.file.name}, header`, text: rp.ancestors.filter((a) => a.path.length === 1).map((a) => `${a.path === "S" ? "Sire" : "Dam "}: ${a.name}`).join("\n") } : undefined,
        note: m.duplicates ? `We had her listed ${m.duplicates + 1} times. I'll merge those into one page.` : undefined,
        answers: [{ id: "link", label: "Link", primary: true }, { id: "no", label: "Not the same mare" }],
      });
      links.push({ strong: dam.name, rest: "dam" });
      if (m.duplicates) duplicates.push({ strong: `${dam.name} listed ${m.duplicates + 1} times`, rest: "merged to 1" });
    } else {
      creates.push({ strong: dam.name, rest: "dam's page" });
    }
  }

  // 3. Sire
  if (sire) {
    const m = pedMatches.get("S")!;
    const foals = uniqueFoals(ctx.foals[normName(sire.name)] ?? []).filter((f) => normName(f.name) !== normName(name));
    const others = foals.map((f) => f.name);
    if (m.status === "new") {
      steps.push({
        id: "sire", kind: "sire", title: "Sire has no page yet", sources: [src],
        text: `**${sire.name}**${sire.reg_no ? ` ${sire.reg_no}` : ""} ${others.length ? `shows up in ${plural(others.length, "other horse's pedigree", "other horses' pedigrees")} (${listNames(others.slice(0, 4))}) but has no page. Create his stallion page and link all ${foals.length + 1} foals?` : "has no page yet. Create his stallion page?"}`,
        confidence: sire.confidence,
        answers: [{ id: "create", label: "Create", primary: true }, { id: "skip", label: "Skip" }],
      });
      creates.push({ strong: sire.name, rest: `stallion page${others.length ? `, ${foals.length + 1} foals` : ""}` });
    } else {
      steps.push({
        id: "sire", kind: "sire", title: "Sire is already here", sources: [SOURCE.registry],
        text: `**${sire.name}**${sire.reg_no ? ` ${sire.reg_no}` : ""} is in the registry. Link ${obj} as a foal?`,
        confidence: m.confidence, answers: [{ id: "create", label: "Link", primary: true }, { id: "skip", label: "Skip" }],
      });
      links.push({ strong: sire.name, rest: "sire" });
    }
  }

  // Ancestors: count new vs linked (sire and dam handled above). Conflicts are listed, never decided silently.
  const deeper = anc.filter((a) => a.path.length > 1);
  const newAnc = deeper.filter((a) => pedMatches.get(a.path)!.status === "new");
  const linkedAnc = deeper.filter((a) => pedMatches.get(a.path)!.status === "linked");
  if (newAnc.length) creates.push({ strong: plural(newAnc.length, "ancestor"), rest: listNames(newAnc.map((a) => a.name)) });
  const damParents = linkedAnc.filter((a) => a.path === "DS" || a.path === "DD");
  if (damParents.length) links.push({ strong: damParents.map((a) => a.name).join(", "), rest: "dam's parents" });
  const otherLinked = linkedAnc.length - damParents.length;
  if (otherLinked > 0) links.push({ strong: `${otherLinked} more ancestors`, rest: "matched by name and number" });
  for (const a of anc) {
    const m = pedMatches.get(a.path)!;
    if (m.conflict) conflicts.push(`${a.name} ${m.conflict}`);
  }
  const ibr = anc.filter(isIbrPlaceholder);
  if (sire) {
    const m = pedMatches.get("S")!;
    const ry = m.registryYear ?? ctx.ancestorYears?.[normName(sire.name)] ?? null;
    if (m.status === "new" && ry && sire.year && ry !== sire.year) {
      m.conflict = `foal year: paper ${sire.year}, registry ${ry}`;
      m.registryYear = ry;
      conflicts.push(`${sire.name} ${m.conflict}`);
    }
    if (m.conflict?.startsWith("foal year"))
      steps.find((x) => x.id === "sire")!.note = `The paper says he was foaled in ${sire.year}. Pedigree records say ${ry}. I'll use the paper unless you say otherwise.`;
  }

  // 4. People: breeder and owner on the paper, owners and riders on a report. One person per name.
  type P = { name: string; paperRoles: string[]; reportRoles: { role: string; years: string | null; horse: string }[]; sources: SourceTag[] };
  const people = new Map<string, P>();
  for (const e of extractions) {
    const s = sourceFor(e);
    for (const x of e.read.people) {
      const n = personName(x.name);
      const p = people.get(normName(n)) ?? { name: n, paperRoles: [], reportRoles: [], sources: [] };
      if (e === subjectE) { const r = x.role === "owner" ? "current owner" : x.role; if (!p.paperRoles.includes(r)) p.paperRoles.push(r); }
      else p.reportRoles.push({ role: x.role, years: x.years, horse: v(e.read.horse.name) ?? "the horse" });
      if (!p.sources.includes(s)) p.sources.push(s);
      people.set(normName(n), p);
    }
  }
  const known = (n: string) => ctx.records.some((r) => r.kind === "person" && normName(r.name) === normName(n));
  const places = (p: P) => p.paperRoles.length + p.reportRoles.length;
  const keyPerson = [...people.values()].find((p) => p.paperRoles.length);
  if (keyPerson) {
    const rr = keyPerson.reportRoles;
    const he = rr.length ? " lists him as" : "";
    steps.push({
      id: "people", kind: "people", title: keyPerson.paperRoles.includes("breeder") ? "Breeder and owner" : "Owner",
      sources: keyPerson.sources,
      text: `**${keyPerson.name.toUpperCase()}** is the ${listNames(keyPerson.paperRoles)} on the paper${known(keyPerson.name) ? ", already in our records" : ""}${rr.length && reportSrc ? `, and the ${reportSrc.label.replace(/^From /, "")}${he} ${listNames(rr.map((r) => `${r.horse}'s ${r.role}${r.years ? ` in ${r.years.replace("-", " to ")}` : ""}`))}` : ""}. ${places(keyPerson) > 1 ? `One person, ${places(keyPerson)} places. ` : ""}Link?`,
      confidence: Math.min(...subjectE.read.people.map((p) => p.confidence ?? 1)),
      quote: { label: "Registration paper (town not shown)", text: subjectE.read.people.map((p) => `${p.role === "owner" ? "CURRENT OWNER" : p.role.toUpperCase()}`.padEnd(15) + p.name.toUpperCase()).join("\n") },
      answers: [{ id: "link", label: "Link", primary: true }, { id: "skip", label: "Skip" }],
    });
    links.push({ strong: keyPerson.name, rest: keyPerson.paperRoles.map((r) => r.replace("current ", "")).join(", ") });
  }
  const newPeople = [...people.values()].filter((p) => p !== keyPerson && !known(p.name));
  if (newPeople.length) creates.push({ strong: listNames(newPeople.map((p) => p.name)), rest: "people" });
  for (const p of [...people.values()].filter((x) => places(x) > 1)) duplicates.push({ strong: `${p.name} in ${places(p)} places`, rest: "one person" });

  // 5. Report results: every placing, totals checked, rows already in our data matched instead of added.
  let resultRows: ResultRow[] = [];
  let earnings: HorseRecordData["earnings"] = null;
  if (report && reportSrc) {
    const rp = report.read;
    const check = checkEarnings(rp);
    const theirResults = ctx.results.filter((r) => r.horse_name == null || normName(r.horse_name) === normName(reportName!));
    const dup = rp.placings.map((p) => theirResults.find((r) => sameResult(p, r)) ?? null);
    const dupCount = dup.filter(Boolean).length;
    const shows = new Set(rp.placings.map((p) => normName(p.show)));
    const newRiders = newPeople;
    const years = [...new Set(rp.placings.map((p) => yearOf(isoDate(p.date))).filter(Boolean))].sort();
    const span = years.length ? (years.length > 1 ? `from ${years[0]} to ${years[years.length - 1]}` : `in ${years[0]}`) : "";
    const examples = [...shows].slice(0, 4).map((s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()));
    const matchedNames = dup.filter(Boolean).map((r) => r!.event);
    steps.push({
      id: "results", kind: "results", title: reportIsDam ? "Dam's earnings" : `${reportName}'s earnings`, sources: [reportSrc],
      text: `**${reportName}** won **${dollars(check.sum)}** in ${plural(check.rows, "placing")} ${span}.${dupCount ? ` ${dupCount} of the checks are already in our results, so I'll match those instead of counting them twice.` : ""}${check.matches === false ? ` The report's printed total is ${dollars(check.printed!)}, which doesn't match the rows (${dollars(check.sum)}). I'll keep both and show the difference.` : ""}`,
      quote: check.printed != null ? { label: `${report.file.name}, totals`, text: `TOTAL EARNINGS FOR ${reportName}      ${money(check.printed)}` } : undefined,
      stats: [
        { n: String(check.rows - dupCount), text: `new results across ${plural(shows.size, "show")}${examples.length ? ` (${examples.join(", ")}...)` : ""}` },
        ...(dupCount ? [{ n: String(dupCount), text: `matched to results we already have: ${listNames([...new Set(matchedNames)])}` }] : []),
        ...(newRiders.length ? [{ n: String(newRiders.length), text: `new people: ${newRiders.map((p) => `${p.name} (${listNames([...new Set(p.reportRoles.map((r) => `${r.role}${r.years ? ` ${r.years.replace("-", " to ")}` : ""}`))])})`).join(", ")}` }] : []),
      ],
      rows: rp.placings.map((p, i) => ({
        date: shortDate(isoDate(p.date)), show: p.show, place: p.place ? `${ordinal(p.place)}${p.round ? ` ${p.round}` : ""}` : "UNKNOWN",
        money: p.money == null ? "UNKNOWN" : money(p.money), rider: p.rider ? personName(p.rider) : "UNKNOWN", dup: Boolean(dup[i]),
      })),
      answers: [{ id: "add", label: "Add all", primary: true }, { id: "skip", label: "Skip these" }],
      note: "Producers aren't printed on the report. I'll fill them in as I find them.",
    });
    creates.push({ strong: `${plural(shows.size, "show")}, ${plural(check.rows - dupCount, "result")}`, rest: `${reportIsDam ? "dam's" : `${reportName}'s`} ${reportSrc.label.replace(/^From /, "").replace(/ PDF$/, "")} record` });
    if (dupCount) duplicates.push({ strong: `${plural(dupCount, "check")} on both the report and our results`, rest: "counted once" });
    const best = rp.placings.reduce<PlacingRead | null>((b, p) => ((p.money ?? 0) > (b?.money ?? -1) ? p : b), null);
    earnings = {
      horse: reportName!, relation: reportIsDam ? "Dam" : "Horse", source: reportSrc, total: check.sum, placings: check.rows,
      years: years.length > 1 ? `${years[0]} to ${years[years.length - 1]}` : years[0] ?? "", reportDate: isoDate(rp.report_date),
      best: best && best.money ? `${dollars(best.money)} · ${best.place ? `${ordinal(best.place)}, ` : ""}${titleCase(best.show)} ${yearOf(isoDate(best.date)) ?? ""}`.trim() : null,
      rows: earningsByYear(rp.placings),
      note: dupCount ? `${plural(dupCount, "check")} (${listNames([...new Set(matchedNames)])}) also match results we already have and are counted once.` : null,
    };
    resultRows = rp.placings.map((p, i) => ({
      id: `report-${i}`, date: isoDate(p.date), event: titleCase(p.show), place: p.place, tie: p.tie, money: p.money,
      rider: p.rider ? personName(p.rider) : null, time: p.time, division: divisionOf(p), className: [p.round, p.code].filter(Boolean).join(" ") || null,
      source: reportSrc, status: "from-upload", note: dup[i] ? "Also in our results" : null,
    }));
  }

  // Later results for the report horse (or the dam) that we already hold: backload, each with its source.
  const backloadFor = reportName ?? dam?.name ?? null;
  const later: ResultRow[] = [];
  if (backloadFor) {
    const lastReport = resultRows.reduce<string | null>((m, r) => (r.date && (!m || r.date > m) ? r.date : m), null);
    for (const r of ctx.results) {
      if (!r.horse_name || normName(r.horse_name) !== normName(backloadFor)) continue;
      if (lastReport && r.date && r.date <= lastReport) continue;
      later.push(resultFromExisting(r));
    }
    if (later.length) links.push({ strong: plural(later.length, "later result"), rest: yearSpan(later) });
  }
  // Possible matches: rows in our data with the name but nothing else to confirm it. Asked, never added on a guess.
  const possible: Record<string, ResultRow> = {};
  for (const r of ctx.results) {
    if (r.has_pedigree) continue;
    const forSubject = r.horse_name && normName(r.horse_name) === normName(name);
    const riderOfReport = !r.horse_name && report && r.rider && report.read.placings.some((p) => p.rider && normName(personName(p.rider)) === normName(r.rider!));
    if (!forSubject && !riderOfReport) continue;
    if (riderOfReport && resultRows.some((x) => x.note && x.date === r.date)) continue;
    const conf = forSubject ? 0.7 : 0.45;
    if (forSubject) {
      possible[`possible-${r.id}`] = { ...resultFromExisting(r), source: SOURCE.registry, status: "confirmed" };
      steps.push({
        id: `possible-${r.id}`, kind: "possible", title: `One more: is this ${obj}?`, sources: [SOURCE.registry], confidence: conf,
        text: `A **${name}** placed ${r.place ? ordinal(r.place) : ""} at ${r.event}${r.place_name ? ` in ${r.place_name.replace(/,\s*[A-Z]{2}$/, "")}` : ""}${r.rider ? `, ridden by ${r.rider}` : ""}. The result doesn't list sire or dam.`,
        answers: [{ id: "yes", label: `Yes, that's ${obj}`, primary: true }, { id: "no", label: "No" }, { id: "unsure", label: "Not sure" }],
      });
    }
  }
  const unsureForReport = report ? ctx.results.filter((r) => !r.has_pedigree && !r.horse_name && r.rider
    && !report.read.placings.some((p) => sameResult(p, r))
    && report.read.placings.some((p) => p.rider && normName(personName(p.rider)) === normName(r.rider!))) : [];

  const sireFoals = sire ? (ctx.foals[normName(sire.name)] ?? []) : [];
  const damFoals = dam ? (ctx.foals[normName(dam.name)] ?? []).filter((f) => normName(f.name) !== normName(name)) : [];
  const foalDupes = [...sireFoals, ...damFoals].reduce<Map<string, number>>((m, f) => m.set(normName(f.name), (m.get(normName(f.name)) ?? 0) + 1), new Map());
  const twice = [...foalDupes.entries()].filter(([, n]) => n > 1).map(([k]) => k);
  if (twice.length) duplicates.push({ strong: listNames(twice), rest: twice.length > 1 ? "each listed twice" : "listed twice" });

  // Draft horse page (everything assumed yes; applyDecisions takes out what the member skips).
  const recFacts: RecordFact[] = [
    { label: "Breed", value: v(h.breed) ?? "UNKNOWN", source: src, quote: h.breed.quote, confidence: h.breed.confidence },
    { label: "Color and sex", value: colorSex ? cap(colorSex) : "UNKNOWN", source: src, quote: [h.color.quote, h.sex.quote].filter(Boolean).join(" "), confidence: colorSex ? h.color.confidence : null },
    { label: "Foaled", value: foaledText(v(h.foal_date), foalIso), source: src, quote: h.foal_date.quote, confidence: h.foal_date.confidence },
    { label: regLabel, value: reg ?? "UNKNOWN", source: src, quote: h.reg_no.quote, confidence: h.reg_no.confidence },
    { label: "Foaled in", value: v(h.foaled_in) ?? "UNKNOWN", source: src, quote: h.foaled_in.quote, confidence: h.foaled_in.confidence },
    { label: "Bred by", value: v(h.conception) ? conceptionShort(v(h.conception)!, false) : "UNKNOWN", source: src, quote: h.conception.quote, confidence: h.conception.confidence },
  ];
  const pedigree: PedNode[] = anc.map((a) => {
    const m = pedMatches.get(a.path)!;
    const year = isIbrPlaceholder(a) ? null : a.year;
    const descr = a.path === "D" ? [m.registryColor && m.registrySex ? cap(`${m.registryColor} ${m.registrySex}`) : null, year].filter(Boolean).join(" · ") : year ?? "";
    return {
      path: a.path, name: a.name, regNo: a.reg_no, year,
      detail: descr,
      status: m.status === "new" ? "new" : "linked",
    };
  });
  const conflictBits: string[] = [];
  for (const a of anc) {
    const m = pedMatches.get(a.path)!;
    if (m.conflict?.startsWith("foal year")) conflictBits.push(`${a.name}'s foal year (paper ${a.year}, registry ${m.registryYear})`);
    if (m.conflict?.startsWith("spelling")) conflictBits.push(`the spelling ${a.name} (registry: ${m.registryName})`);
  }
  let conflictsNote = conflictBits.length
    ? `Paper and registry disagree on ${plural(conflictBits.length, "thing")}: ${listNames(conflictBits)}. The paper wins here.`
    : null;
  if (ibr.length) {
    const s = `The "(1901)" years on the paper are AQHA placeholders for horses registered as imports (01IBR), so I left them off.`;
    conflictsNote = conflictsNote ? `${conflictsNote} ${s}` : s;
    conflicts.push(`${listNames(ibr.map((a) => normName(a.name)))} show '(1901)' on the paper, a placeholder year`);
  }
  const riderSpan = (n: string) => {
    const ys = [...(report?.read.placings ?? []).filter((p) => p.rider && normName(personName(p.rider)) === normName(n)).map((p) => yearOf(isoDate(p.date))),
      ...later.filter((r) => r.rider && normName(r.rider) === normName(n)).map((r) => yearOf(r.date))].filter(Boolean).sort() as string[];
    return ys.length ? (ys[0] === ys[ys.length - 1] ? ys[0] : `${ys[0]} to ${ys[ys.length - 1]}`) : "";
  };
  const peopleLines: PersonLine[] = [...people.values()]
    .filter((p) => p.paperRoles.length || (reportIsDam && known(p.name) && p.reportRoles.some((r) => r.role === "rider")))
    .map((p) => ({
      name: p.name,
      role: p.paperRoles.length
        ? cap(p.paperRoles.map((r, i) => (i === 0 ? r : r.replace(/^current /, "current "))).join(" · ")) + (foalIso && p.paperRoles.includes("current owner") ? ` since ${longDate(foalIso)}` : "")
        : `Rode ${pron === "she" ? "her" : "his"} dam ${riderSpan(p.name)}`.trim(),
      linked: known(p.name) || p.paperRoles.length > 0, source: p.sources[0],
    }));
  const media: MediaItem[] = extractions.map((e, i) => ({
    id: `file-${i}`, title: e.read.document_kind === "registration_paper" ? "Registration paper" : e.read.document_kind === "earnings_report" ? `${/equi-?stat/i.test(e.read.document_title) ? "Equistat report" : "Earnings report"}${e.file.pages ? `, ${plural(e.file.pages, "page")}` : ""}` : e.file.name,
    kind: e.file.kind === "pdf" ? "pdf" : e.file.kind === "video" ? "video" : e.file.kind === "photo" ? "photo" : "other",
    path: e.file.path ?? null,
    tags: [
      ...(v(e.read.horse.name) ? [{ kind: "horse" as const, label: v(e.read.horse.name)! }] : []),
      ...(e.read.document_kind === "registration_paper" ? e.read.people.filter((p) => p.role === "breeder").map((p) => ({ kind: "breeder" as const, label: personName(p.name) })) : []),
      ...(e.read.placings.length ? [{ kind: "event" as const, label: plural(new Set(e.read.placings.map((p) => normName(p.show))).size, "show") }] : []),
      ...(e.read.placings.length ? [{ kind: "rider" as const, label: listNames([...new Set(e.read.placings.filter((p) => p.rider).map((p) => personName(p.rider!)))]) }] : []),
    ],
  }));
  const offspring: OffspringGroup[] = [];
  if (sire && sireFoals.length) offspring.push({ title: `Sire: ${sire.name}`, source: SOURCE.registry, note: `${pedMatches.get("S")!.status === "new" ? "New stallion page" : "Stallion page"} · ${plural(uniqueFoals(sireFoals).length + (sireFoals.some((f) => normName(f.name) === normName(name)) ? 0 : 1), "foal")} linked`,
    items: [{ name, detail: yearOf(foalIso) ?? "", money: null }, ...uniqueFoals(sireFoals).filter((f) => normName(f.name) !== normName(name)).map((f) => foalItem(f, ctx))] });
  if (dam && damFoals.length) offspring.push({ title: "Half siblings through his dam".replace("his", pron === "she" ? "her" : "his"), source: SOURCE.registry, note: "",
    items: uniqueFoals(damFoals).map((f) => foalItem(f, ctx)) });

  const possibleForDam = unsureForReport[0];
  const draft: HorseRecordData = {
    name, sex, sources: [src, ...(subjectMatch.status === "linked" || linkedAnc.length ? [SOURCE.registry] : [])],
    facts: recFacts, pedigree, pedigreeSource: src, conflictsNote, people: peopleLines,
    results: [], earnings, laterResults: later,
    question: possibleForDam && reportName ? { id: possibleForDam.id, text: `Our data shows ${possibleForDam.rider} ${possibleForDam.place ? ordinal(possibleForDam.place) : "placed"} at ${possibleForDam.place_name ?? possibleForDam.event}${possibleForDam.date ? ` on ${shortDate(possibleForDam.date)}` : ""}${possibleForDam.money ? ` for ${dollars(possibleForDam.money)}` : ""}. It's not on the report. Was she riding ${reportName}?` } : null,
    offspring, media,
    summary: null,
  };
  const pending = report ? `Still looking up producers for ${plural(new Set(report.read.placings.map((p) => normName(p.show))).size, "show")} on the ${reportSrc!.label.replace(/^From /, "").replace(/ PDF$/, "")} report.` : null;
  const counts = { creates: countLines(creates), links: countLines(links), duplicates: duplicates.length };
  draft.summary = { uploads: extractions.length, ...counts, pending };

  const docWords = extractions.map((e) => {
    const t = e.read.document_kind === "registration_paper" ? `${/AQHA/i.test(e.read.document_title) ? "an AQHA " : "a "}registration paper` : e.read.document_kind === "earnings_report" ? `the ${/equi-?stat/i.test(e.read.document_title) ? "Equistat" : "earnings"} record` : `a ${e.read.document_title}`;
    return { e, t };
  });
  const intro = docWords.map(({ e, t }, i) => {
    const who = v(e.read.horse.name);
    const lead = extractions.length > 1 ? `The ${e.file.kind === "photo" ? "photo" : e.file.kind === "pdf" ? "PDF" : "file"} is` : "This is";
    const rel = e === report && reportIsDam ? `, ${pron === "she" ? "her" : "his"} dam` : "";
    return `${i === 0 || extractions.length > 1 ? lead : ""} **${t} for ${who ?? "an unnamed horse"}**${rel}.`;
  }).join(" ") + (report && reportIsDam ? " I'll give each one its own page and link them." : "");

  return {
    version: 1, subject: name, intro, files,
    checked: `Read ${extractions.length === 1 ? "the file" : extractions.length === 2 ? "both files" : `all ${extractions.length} files`} and checked them against the horse registry${ctx.registryDown ? " (not reachable right now, so nothing was matched)" : ""} and our results`,
    steps, adds: { creates, links, duplicates, files: media.map((m) => ({ strong: m.title, rest: `tagged ${m.tags.map((t) => t.label).join(", ")}` })) },
    counts, conflicts, pending, draft, reportResults: resultRows.filter((r) => !r.note), possible,
  };
}

function countLines(lines: Line[]): number {
  return lines.reduce((n, l) => {
    const m = /^(\d+)\s/.exec(l.strong);
    if (m && !/result|show|check/.test(l.strong)) return n + Number(m[1]);
    if (/result|show|check/.test(l.strong)) return n;
    return n + l.strong.split(/, | and /).length;
  }, 0);
}
function yearSpan(rows: ResultRow[]) {
  const ys = rows.map((r) => yearOf(r.date)).filter(Boolean).sort();
  return ys.length ? (ys[0] === ys[ys.length - 1] ? ys[0]! : `${ys[0]} to ${ys[ys.length - 1]}`) : "";
}
function uniqueFoals(list: RegistryFoal[]) {
  const seen = new Set<string>();
  return list.filter((f) => (seen.has(normName(f.name)) ? false : (seen.add(normName(f.name)), true)));
}
function foalItem(f: RegistryFoal, ctx: MatchContext) {
  const best = ctx.results.filter((r) => r.horse_name && normName(r.horse_name) === normName(f.name) && r.money)
    .sort((a, b) => (b.money ?? 0) - (a.money ?? 0))[0];
  return {
    name: f.name,
    detail: [yearOf(f.foaled), best ? `${best.place ? ordinal(best.place) + ", " : ""}${best.event}${best.date ? ` ${yearOf(best.date)}` : ""}` : null].filter(Boolean).join(" · "),
    money: best?.money ?? null,
  };
}
export function titleCase(s: string) {
  return s.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase()).replace(/\b(Fut|Ft)\b/g, "Futurity").replace(/\bBr\b/g, "Barrel");
}
function conceptionShort(s: string, long: boolean) {
  const t = s.toLowerCase();
  const parts = [t.includes("embryo") ? "Embryo transfer" : null, long && t.includes("frozen") ? "frozen semen" : null, long && t.includes("cooled") ? "cooled semen" : null].filter(Boolean);
  return parts.length ? parts.join(", ") : cap(s);
}
// "BROP4D" -> "4D"; restricts "FT1D" -> futurity 1D.
export function divisionOf(p: { code: string | null; restricts: string | null }): string | null {
  const r = p.restricts ?? "";
  const d = /(\d)D\b/.exec(r)?.[1] ?? /(\d)D$/.exec(p.code ?? "")?.[1];
  const tags = [/FT/.test(r) ? "Futurity" : null, /S9/.test(r) ? "Slot" : null, /02/.test(r) ? "Sire incentive" : null].filter(Boolean);
  const div = d ? `${d}D` : null;
  return [div, ...tags].filter(Boolean).join(" · ") || null;
}
export function resultFromExisting(r: ExistingResult): ResultRow {
  return {
    id: r.id, date: r.date, event: r.event, city: r.place_name ?? null, producer: r.producer ?? null, className: r.class_name ?? null,
    place: r.place, money: r.money, rider: r.rider, time: r.time ?? null, division: r.division ?? null,
    source: { kind: "registry", label: r.source || "Registry data" }, status: "official",
  };
}

// ---------- Applying the member's answers ----------

export type Decisions = Record<string, string>;
export type WritePlan = {
  saveHorse: boolean;
  horse: { name: string; reg_no: string | null; registry_ids: string[] };
  createHorses: { name: string; reg_no: string | null; role: string }[];
  linkHorses: { name: string; registry_ids: string[]; role: string }[];
  people: { name: string; roles: string[]; link: boolean }[];
  results: ResultRow[];
  confirmed: string[];
};

// What gets saved after the member answers. Unanswered questions count as "not yet": nothing is saved
// for them. "No, different horse" on the first question saves nothing at all.
export function applyDecisions(p: Proposal, d: Decisions, extractions: Extraction[]): { record: HorseRecordData; plan: WritePlan } {
  const record: HorseRecordData = structuredClone(p.draft);
  const plan: WritePlan = { saveHorse: d.horse === "yes", horse: { name: p.subject, reg_no: null, registry_ids: [] }, createHorses: [], linkHorses: [], people: [], results: [], confirmed: [] };
  if (!plan.saveHorse) return { record, plan };
  const paper = extractions.find((e) => normName(e.read.horse.name.value ?? "") === normName(p.subject));
  plan.horse.reg_no = paper?.read.horse.reg_no.value ?? null;
  if (d.sire !== "create") {
    record.pedigree = record.pedigree.map((n) => (n.path === "S" ? { ...n, status: "skipped" } : n));
    record.offspring = record.offspring.filter((o) => !o.title.startsWith("Sire"));
  }
  if (d.dam !== "link") {
    record.pedigree = record.pedigree.map((n) => (n.path === "D" && n.status === "linked" ? { ...n, status: "skipped" } : n));
  }
  if (d.people !== "link") record.people = record.people.map((x) => ({ ...x, linked: false }));
  if (d.results !== "add") { record.earnings = null; record.laterResults = []; record.question = null; }
  for (const n of record.pedigree) {
    if (n.status === "new") plan.createHorses.push({ name: n.name, reg_no: n.regNo, role: n.path });
    if (n.status === "linked") plan.linkHorses.push({ name: n.name, registry_ids: [], role: n.path });
  }
  plan.people = record.people.map((x) => ({ name: x.name, roles: [x.role], link: x.linked }));
  for (const s of p.steps.filter((x) => x.kind === "possible")) {
    const row = p.possible[s.id];
    if (d[s.id] === "yes" && row) {
      plan.confirmed.push(row.id);
      record.results.push(row);
    }
  }
  plan.results = d.results === "add" ? p.reportResults : [];
  record.sources = [...new Set(record.sources.map((x) => x.kind))].map((k) => SOURCE[k as SourceKind] ?? SOURCE.upload);
  return { record, plan };
}
