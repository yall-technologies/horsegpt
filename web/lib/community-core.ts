// Community records: trust levels, record status, claim rules and sire roll-ups.
// Pure helpers (no server imports), so screens, data functions and unit tests share one copy.
// Rules follow the community records plan (2026-12-16), sections 5 to 8.
import type { ResultRow } from "@core/records/result-row";

// ---------- Trust levels (plan section 5) ----------

export type TrustLevel = 1 | 2 | 3 | 4 | 5;

export const TRUST: Record<TrustLevel, { name: string; what: string; counts: boolean }> = {
  1: { name: "Association verified", what: "Matches an association or registry record, or a DNA report.", counts: true },
  2: { name: "Producer verified", what: "Posted or confirmed by the verified producer or show secretary of the event.", counts: true },
  3: { name: "Published source", what: "Copied from a public results page or sheet, with a link to it.", counts: true },
  4: { name: "Community, with proof", what: "Added by a member with proof: a photo of the posted results, a time sheet or a payout stub.", counts: true },
  5: { name: "Community, unproven", what: "Typed in with no proof. Not counted in leaderboards or sire numbers until proof is added.", counts: false },
};

export const asTrust = (n: unknown): TrustLevel | null => {
  const v = Number(n);
  return v === 1 || v === 2 || v === 3 || v === 4 || v === 5 ? v : null;
};

// Trust for a result line already in the app. Uses the row's own level when the backend sends one;
// otherwise works it out from where the row came from.
export function trustOfResult(r: Pick<ResultRow, "source" | "status"> & { trust?: number | null }): TrustLevel {
  const own = asTrust(r.trust);
  if (own) return own;
  if (r.status === "added-by-rider") return 5;
  switch (r.source.kind) {
    case "registry":
    case "web":
    case "confirmed":
      return 3;
    case "paper":
    case "report":
    case "upload":
      return 4;
    default:
      return 5;
  }
}

// ---------- Status of a record (plan section 6) ----------

export type RecordStatus = "pending" | "official" | "disputed" | "corrected" | "upheld" | "final";
export const PENDING_DAYS = 14;
const DAY = 86_400_000;

export function officialOn(addedAt: string, days = PENDING_DAYS): string {
  return new Date(Date.parse(addedAt) + days * DAY).toISOString().slice(0, 10);
}

const fmt = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

// Labels describe the process, never a person ("Disputed: evidence under review", never "fake").
export function statusLabel(s: RecordStatus, o: { officialOn?: string | null; was?: string | null; now?: string | null } = {}): string {
  switch (s) {
    case "pending": return o.officialOn ? `Pending: official ${fmt(o.officialOn)} unless disputed` : "Pending";
    case "official": return "Official";
    case "disputed": return "Disputed: evidence under review";
    case "corrected": return o.was && o.now ? `Corrected: was ${o.was}, now ${o.now}` : "Corrected after review";
    case "upheld": return "Reviewed: record stands";
    case "final": return "Final";
  }
}

// ---------- "This is wrong" claims (plan sections 6 to 8) ----------

export type ClaimField = "placing" | "time" | "money" | "horse" | "rider" | "owner" | "sire" | "dam" | "date" | "not_real" | "not_me" | "registered_name" | "foaled" | "breed" | "color" | "sex" | "record";
export type ClaimType = "result" | "identity" | "existence";

export const CLAIM_FIELDS: { key: ClaimField; label: string; type: ClaimType; hint: string; answer?: string }[] = [
  { key: "placing", label: "Placing", type: "result", hint: "For example 2nd, not 3rd" },
  { key: "time", label: "Time", type: "result", hint: "As printed, like 15.234" },
  { key: "money", label: "Money", type: "result", hint: "The check amount" },
  { key: "date", label: "Date", type: "result", hint: "The day of the run" },
  { key: "horse", label: "Horse", type: "identity", hint: "The horse's registered name" },
  { key: "rider", label: "Rider", type: "identity", hint: "Who rode" },
  { key: "owner", label: "Owner", type: "identity", hint: "Who owned the horse that day" },
  { key: "sire", label: "Sire", type: "existence", hint: "The sire's registered name" },
  { key: "dam", label: "Dam", type: "existence", hint: "The dam's registered name" },
  { key: "not_real", label: "This horse or result doesn't exist", type: "existence", hint: "Tell us what you know", answer: "Does not exist" },
  { key: "not_me", label: "This name is a different person", type: "existence", hint: "Tell us what you know", answer: "Take this name off the page" },
  // Facts that can lock once a horse is tied to its registry record. Only that screen offers these.
  { key: "registered_name", label: "Registered name", type: "existence", hint: "As printed on the papers" },
  { key: "foaled", label: "Foaling date", type: "existence", hint: "A day like 2019-04-02, or just the year" },
  { key: "breed", label: "Breed", type: "existence", hint: "As printed on the papers" },
  { key: "color", label: "Color", type: "existence", hint: "As printed on the papers" },
  { key: "sex", label: "Sex", type: "existence", hint: "Mare, gelding, stallion, filly or colt" },
  { key: "record", label: "Registry record", type: "existence", hint: "Tell us what you know", answer: "This is not this horse's record" },
];

export const REASON_MAX = 280;
export const VOTES_PER_DAY = 30;
// Used only if the Admin setting can't be read. The days in force are the claim_appeal_days row.
export const APPEAL_DAYS = 10;

export type ClaimRule = { type: ClaimType; open: boolean; deadline: string | null; evidenceRequired: boolean; note: string };

// How long a claim can be filed, and whether proof is needed (plan section 6 deadlines).
// Imported records (old results we copied in) can be questioned any time, but only with proof.
export function claimRule(field: ClaimField, postedAt: string | null, imported: boolean, now = new Date()): ClaimRule {
  const type = CLAIM_FIELDS.find((f) => f.key === field)?.type ?? "result";
  if (type === "existence") return { type, open: true, deadline: null, evidenceRequired: false, note: "No time limit for this kind of claim." };
  if (imported) return { type, open: true, deadline: null, evidenceRequired: true, note: "This is an older record we brought in. You can question it any time, with proof." };
  const days = type === "result" ? 30 : 365;
  if (!postedAt) return { type, open: true, deadline: null, evidenceRequired: false, note: "" };
  const deadline = new Date(Date.parse(postedAt) + days * DAY).toISOString().slice(0, 10);
  const open = now.getTime() <= Date.parse(`${deadline}T23:59:59Z`);
  return {
    type, open, deadline, evidenceRequired: !open,
    note: open ? `Claims about this close ${fmt(deadline)} (${days === 30 ? "30 days" : "1 year"} after it was posted).`
      : `The usual ${days === 30 ? "30-day" : "1-year"} window closed ${fmt(deadline)}. You can still send it with proof.`,
  };
}

export type ClaimStatus = "question" | "filed" | "in_review" | "corrected" | "upheld" | "rejected" | "appealed" | "final" | "withdrawn";

export const CLAIM_STATUS: Record<ClaimStatus, { label: string; tone: "neutral" | "warn" | "ok" | "teal" }> = {
  question: { label: "Question sent to whoever added it", tone: "neutral" },
  filed: { label: "Filed", tone: "neutral" },
  in_review: { label: "In review: evidence under review", tone: "warn" },
  corrected: { label: "Decided: record corrected", tone: "ok" },
  upheld: { label: "Decided: record stands", tone: "neutral" },
  rejected: { label: "Decided: not enough to change it", tone: "neutral" },
  appealed: { label: "Appeal in review", tone: "warn" },
  final: { label: "Final", tone: "neutral" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
};

export const isOpenClaim = (s: ClaimStatus) => s === "question" || s === "filed" || s === "in_review" || s === "appealed";
export const isDecided = (s: ClaimStatus) => s === "corrected" || s === "upheld" || s === "rejected";

export type TrackStep = { key: "filed" | "review" | "decided" | "appeal"; label: string; state: "done" | "now" | "next" };

// Filed -> In review -> Decided (-> Appeal). Plain steps for the status tracker.
export function claimSteps(s: ClaimStatus): TrackStep[] {
  const order = ["filed", "review", "decided"] as const;
  const at = s === "filed" || s === "question" ? 0 : s === "in_review" ? 1 : s === "withdrawn" ? 0 : 2;
  const steps: TrackStep[] = order.map((key, i) => ({
    key, label: key === "filed" ? "Filed" : key === "review" ? "In review" : "Decided",
    state: i < at ? "done" : i === at ? (isOpenClaim(s) ? "now" : "done") : "next",
  }));
  if (s === "appealed" || s === "final") steps.push({ key: "appeal", label: "Appeal", state: s === "appealed" ? "now" : "done" });
  return steps;
}

export function canAppeal(s: ClaimStatus, decidedAt: string | null, appealedBefore: boolean, now = new Date(), days = APPEAL_DAYS) {
  if (!isDecided(s) || appealedBefore || !decidedAt) return false;
  return now.getTime() <= Date.parse(decidedAt) + days * DAY;
}

// ---------- Earned rights (plan section 8) ----------

export type Rights = "new" | "voter" | "trusted" | "producer" | "staff";
export type Reputation = {
  rights: Rights; accepted: number; rejected: number; agreement: number | null; openClaims: number; votesToday: number;
  accountDays: number; suspendedUntil: string | null;
};

export const RIGHTS: Record<Rights, { name: string; can: string }> = {
  new: { name: "New member", can: "Add results and file claims." },
  voter: { name: "Auditor", can: "Vote on claims in the audit queue." },
  trusted: { name: "Trusted auditor", can: "Your vote counts double, and you can close simple claims." },
  producer: { name: "Verified producer", can: "Results you post for your own events are Producer verified." },
  staff: { name: "Staff", can: "Final call, locks and merges." },
};

export const canVote = (r: Rights) => r !== "new";

// What it takes to vote: 14 days and 10 accepted items. Returns null once reached.
export function toVoting(rep: Pick<Reputation, "rights" | "accepted" | "accountDays">) {
  if (canVote(rep.rights)) return null;
  return { days: Math.max(0, 14 - rep.accountDays), items: Math.max(0, 10 - rep.accepted) };
}

// ---------- Sire roll-ups (plan section 4) ----------

export type SireResult = {
  horse: string; recordId: string | null; foalYear: number | null; dam: string | null; parentageTrust: TrustLevel;
  event: string; date: string | null; discipline: string | null; division: string | null; place: number | null; money: number | null;
  trust: TrustLevel; status: RecordStatus; source: string; fromMember: boolean;
};

export type Figure = { value: number; counted: number; trust: Record<TrustLevel, number>; sources: string[]; fromMembers: number; pending: number };
export type OffspringLine = {
  horse: string; recordId: string | null; foalYear: number | null; dam: string | null; parentageTrust: TrustLevel;
  runs: number; placings: number; money: number; best: TrustLevel; sources: string[]; fromMembers: number; counted: boolean;
};
export type SireRollup = {
  offspring: Figure; earners: Figure; money: Figure; average: number; runs: Figure; placings: Figure;
  top: OffspringLine[]; notCounted: { horses: number; results: number; why: string[] };
  disciplines: string[]; years: string[];
};

const emptyFig = (): Figure => ({ value: 0, counted: 0, trust: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, sources: [], fromMembers: 0, pending: 0 });
function addTo(f: Figure, r: SireResult, v: number) {
  f.value = Math.round((f.value + v) * 100) / 100;
  f.counted += 1;
  f.trust[r.trust] += 1;
  if (!f.sources.includes(r.source)) f.sources.push(r.source);
  if (r.fromMember) f.fromMembers += 1;
  if (r.status === "pending") f.pending += 1;
}

// A result counts toward a sire when the parentage is T4 or better, the result itself is T4 or better,
// and it isn't under an open dispute that hides it. Disputed rows stay listed but are not counted.
export const countsForSire = (r: Pick<SireResult, "parentageTrust" | "trust" | "status">) =>
  r.parentageTrust <= 4 && r.trust <= 4 && r.status !== "disputed";

export function rollupSire(rows: SireResult[], filter: { discipline?: string | null; year?: string | null } = {}): SireRollup {
  const disciplines = [...new Set(rows.map((r) => r.discipline).filter((d): d is string => Boolean(d)))].sort();
  const years = [...new Set(rows.map((r) => r.date?.slice(0, 4)).filter((y): y is string => Boolean(y)))].sort().reverse();
  const inView = rows.filter((r) => (!filter.discipline || r.discipline === filter.discipline) && (!filter.year || r.date?.startsWith(filter.year)));
  const runs = emptyFig(), placings = emptyFig(), money = emptyFig(), offspring = emptyFig(), earners = emptyFig();
  const by = new Map<string, OffspringLine>();
  const why = new Set<string>();
  let skipped = 0;
  for (const r of inView) {
    const line = by.get(r.horse) ?? { horse: r.horse, recordId: r.recordId, foalYear: r.foalYear, dam: r.dam, parentageTrust: r.parentageTrust,
      runs: 0, placings: 0, money: 0, best: 5 as TrustLevel, sources: [], fromMembers: 0, counted: false };
    by.set(r.horse, line);
    if (!countsForSire(r)) {
      skipped += 1;
      if (r.parentageTrust > 4) why.add("the sire on the horse's record is unproven");
      else if (r.trust > 4) why.add("the result was typed in without proof");
      else why.add("the result is under review");
      continue;
    }
    line.counted = true;
    line.runs += 1;
    addTo(runs, r, 1);
    if (r.place != null) { line.placings += 1; addTo(placings, r, 1); }
    if (r.money) { line.money = Math.round((line.money + r.money) * 100) / 100; addTo(money, r, r.money); }
    if (r.trust < line.best) line.best = r.trust;
    if (!line.sources.includes(r.source)) line.sources.push(r.source);
    if (r.fromMember) line.fromMembers += 1;
  }
  const lines = [...by.values()];
  for (const l of lines.filter((x) => x.counted)) {
    // Offspring counts rest on the sire link, so their trust is the parentage trust.
    const pseudo = { trust: l.parentageTrust, source: l.sources[0] ?? "", fromMember: l.fromMembers > 0, status: "official" } as SireResult;
    addTo(offspring, pseudo, 1);
    if (l.money > 0) addTo(earners, pseudo, 1);
  }
  const top = lines.filter((l) => l.counted).sort((a, b) => b.money - a.money || b.placings - a.placings || a.horse.localeCompare(b.horse));
  return {
    offspring, earners, money, runs, placings, average: earners.value ? Math.round((money.value / earners.value) * 100) / 100 : 0,
    top, notCounted: { horses: lines.filter((l) => !l.counted).length, results: skipped, why: [...why] }, disciplines, years,
  };
}

// "T3 x 40, T4 x 6": the trust mix behind one figure, strongest first.
export function trustMix(f: Figure): { level: TrustLevel; n: number }[] {
  return ([1, 2, 3, 4, 5] as TrustLevel[]).filter((l) => f.trust[l] > 0).map((level) => ({ level, n: f.trust[level] }));
}
