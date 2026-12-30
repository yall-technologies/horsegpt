import { addDays, addMonths, daysBetween, longDate } from "../../../../lib/care-dates.ts";
import { cogginsLastDay, decidingCoggins, isNegative, isPositive, isWaiting, unclearWords } from "../../../../lib/vaccines.ts";
import type { TravelRule } from "./lists";

// Will this horse's papers pass where it is going, on the day it goes? Pure, unit-tested in tests/unit/horse-health-papers.test.mjs.
export type HealthPaper = { id: string; animalId: string; kind: "coggins" | "health_certificate" | "passport"; date: string; expiresOn: string | null; result: string | null; lab: string | null; number: string | null; filePaths: string[];
  /** What a Coggins says, for the horse passport's own check. */ answer?: "negative" | "positive" | "none" };
export type PapersOnFile = Partial<Record<HealthPaper["kind"], HealthPaper>>;
export type PaperNumbers = { daysheet_coggins_months: number; health_certificate_days: number; health_passport_months: number; health_paper_last_days: number; health_rule_stale_days: number };
export type Trip = { on: string; from: string | null; to: string[] };
export type PaperState = "ok" | "soon" | "expired" | "missing" | "positive" | "waiting" | "unclear" | "check";
export type PaperLine = { key: string; label: string; state: PaperState; words: string };

const earliest = (...days: (string | null | undefined)[]) => days.filter((d): d is string => Boolean(d)).sort()[0] ?? null;

/** The newest paper of each kind for every horse. Give the papers newest first. Which Coggins decides is decidingCoggins, the same for every health page. */
export function newestPapers(papers: HealthPaper[]): Map<string, PapersOnFile> {
  const out = new Map<string, PapersOnFile>();
  for (const p of papers) { const mine = out.get(p.animalId) ?? {}; if (!mine[p.kind]) out.set(p.animalId, { ...mine, [p.kind]: p }); }
  for (const [id, mine] of out) if (mine.coggins) mine.coggins = decidingCoggins(papers.filter((p) => p.animalId === id && p.kind === "coggins"), (p) => p.date, (p) => p.result);
  return out;
}

/** The last day a Coggins counts, or a stricter state's months when that comes first. */
export const cogginsUntil = (p: HealthPaper, n: PaperNumbers, stateMonths?: number | null) =>
  earliest(cogginsLastDay(p.date, p.expiresOn, n.daysheet_coggins_months), stateMonths ? addMonths(p.date, stateMonths) : null) ?? p.date;

/** The last day a health certificate counts: its own date or Admin's number of days, or a stricter state's days, whichever comes first. */
const certificateUntil = (p: HealthPaper, n: PaperNumbers, stateDays?: number | null) => earliest(p.expiresOn, addDays(p.date, stateDays ?? n.health_certificate_days)) ?? p.date;

/** A Coggins or certificate with the end date the health pages go by, filled in when the paper has none written. */
export const withEndDate = (p: HealthPaper | undefined, n: PaperNumbers): HealthPaper | undefined =>
  p && { ...p, expiresOn: p.kind === "coggins" ? cogginsUntil(p, n) : p.kind === "health_certificate" ? certificateUntil(p, n) : p.expiresOn };

function dated(until: string, on: string, lastDays: number, good: string): Pick<PaperLine, "state" | "words"> {
  const left = daysBetween(on, until);
  if (left < 0) return { state: "expired", words: `Ran out ${longDate(until)}.` };
  return { state: left <= lastDays ? "soon" : "ok", words: `${good} until ${longDate(until)}.` };
}
function cogginsLine(p: HealthPaper | undefined, trip: Trip, n: PaperNumbers, months: number | null): PaperLine {
  const line = { key: "coggins", label: "Coggins test" };
  if (!p) return { ...line, state: "missing", words: "None on file." };
  if (isPositive(p.result)) return { ...line, state: "positive", words: `The test on ${longDate(p.date)} was positive. This horse can't travel or show. Call your vet now and your state's animal health office.` };
  if (isWaiting(p.result)) return { ...line, state: "waiting", words: `Tested ${longDate(p.date)}. It counts once the lab says negative.` };
  const until = dated(cogginsUntil(p, n, months), trip.on, n.health_paper_last_days, `Tested ${longDate(p.date)}, good`);
  if (until.state !== "expired" && !isNegative(p.result)) return { ...line, state: "unclear", words: `Tested ${longDate(p.date)}. ${unclearWords(p.result)}` };
  return { ...line, ...until };
}
function certificateLine(p: HealthPaper | undefined, trip: Trip, n: PaperNumbers, days: number | null): PaperLine {
  const line = { key: "certificate", label: "Health certificate" };
  if (!p) return { ...line, state: "missing", words: "None on file. Your vet writes one shortly before the trip." };
  return { ...line, ...dated(certificateUntil(p, n, days), trip.on, n.health_paper_last_days, `Written ${longDate(p.date)}. Good`) };
}

const least = (all: (number | null)[]) => { const real = all.filter((x): x is number => x != null); return real.length ? Math.min(...real) : null; };
/** Every paper one horse needs for one trip, by the strictest state on it. */
export function checkPapers(papers: PapersOnFile, trip: Trip, rules: TravelRule[], n: PaperNumbers): PaperLine[] {
  const going = trip.to.flatMap((s) => rules.find((r) => r.state === s) ?? []);
  const crosses = trip.to.some((s) => s !== trip.from);
  const lines = [cogginsLine(papers.coggins, trip, n, least(going.map((r) => r.cogginsMonths)))];
  if (crosses) lines.push(certificateLine(papers.health_certificate, trip, n, least(going.map((r) => r.certificateDays))));
  if (crosses && papers.passport) {
    const until = papers.passport.expiresOn ?? addMonths(papers.passport.date, n.health_passport_months);
    lines.push({ key: "passport", label: "Equine passport", ...dated(until, trip.on, n.health_paper_last_days, "Good") });
  }
  for (const r of going.filter((x) => x.permit && x.state !== trip.from)) lines.push({ key: `permit-${r.state}`, label: `${r.name} permit`, state: "check", words: `${r.name} wants a permit before you haul in. Ask your vet to get the number.` });
  return lines;
}
/** The word for the whole horse: the worst line wins. A permit to ask about never turns a horse red. */
export function overall(lines: PaperLine[]): PaperState {
  const order: PaperState[] = ["positive", "expired", "missing", "unclear", "waiting", "soon", "check", "ok"];
  return order.find((s) => lines.some((l) => l.state === s)) ?? "ok";
}
/** A rule nobody has looked at in Admin's number of days says so. */
export const ruleIsStale = (checkedOn: string | null | undefined, today: string, days: number) => !checkedOn || daysBetween(checkedOn, today) > days;
