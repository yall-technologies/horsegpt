import { z } from "zod";
import { money } from "./money";
import { normName } from "./norm-name";

// ---------- What the model returns for one file ----------

const Fact = z.object({
  value: z.string().nullable().describe("Exactly as printed. null when it is not on the page or can't be read."),
  confidence: z.number().min(0).max(1).nullable().describe("0 to 1: how sure the reading is."),
  region: z.string().describe("Where on the page, e.g. 'subject block, left center' or 'page 2 header'."),
  quote: z.string().describe("The exact words read, as printed. Empty when nothing was read."),
});

export const Ancestor = z.object({
  path: z.string().regex(/^[SD]{1,3}$/).describe("S = sire, D = dam; SD = sire's dam; up to 3 letters."),
  name: z.string(),
  reg_no: z.string().nullable(),
  year: z.string().nullable().describe("Foal year as printed, e.g. '1991'. Keep placeholder years such as '1901'."),
  confidence: z.number().min(0).max(1).nullable(),
  region: z.string(),
});

export const Person = z.object({
  name: z.string().describe("Person or business name as printed. Never an address, phone or email."),
  role: z.enum(["breeder", "owner", "rider", "producer"]),
  years: z.string().nullable().describe("e.g. '2015-2017' when the report gives years."),
  confidence: z.number().min(0).max(1).nullable(),
  region: z.string(),
});

export const Placing = z.object({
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


export const cents = (n: number) => Math.round(n * 100);


export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const yearOf = (s: string | null | undefined) => (s && /(\d{4})/.exec(s)?.[1]) || null;

const pct = (c: number | null | undefined) => (c == null ? null : Math.round(c * 100));

export type EarningsYear = { year: string; owners: string[]; riders: string[]; placings: number; earnings: number };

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


export const v = (f: FactRead) => (f.value && f.value.trim()) || null;
