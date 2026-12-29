// What each kind of care is called, which saved kinds count for it, and which calendar dates are about it.
import { kindLabel } from "../../../../../../lib/care-kinds.ts";
import { categoryOf, type Category } from "../../../../../../lib/due-rules.ts";
import { vaccineByKey, vaccinesIn } from "../../../../../../lib/vaccines.ts";
import type { CalendarEntry, CareRecord } from "../records.ts";
import type { Topic } from "./words.ts";

type Spec = {
  noun: string; question: string; kinds: string[];
  /** A saved kind that does not say whether it was this. It is mentioned, never counted. */
  maybe?: string;
  category?: Category; title?: RegExp;
};

export const SPECS: Record<Topic, Spec> = {
  worm: { noun: "worming", question: "wormed", kinds: ["deworm"], category: "deworm", title: /worm/i },
  fecal: { noun: "fecal egg count", question: "given a fecal egg count", kinds: ["fecal_count"], title: /fecal|egg count/i },
  vaccine: { noun: "vaccine", question: "vaccinated", kinds: ["vaccine"], category: "vaccine", title: /vaccin|booster|\bshots?\b/i },
  coggins: { noun: "Coggins test", question: "given a Coggins test", kinds: ["coggins"], category: "coggins", title: /coggins/i },
  certificate: { noun: "health certificate", question: "given a health certificate", kinds: ["health_certificate"], title: /health cert|\bcvi\b/i },
  farrier: { noun: "farrier visit", question: "seen by the farrier", kinds: ["trim", "reset", "new_shoes", "farrier"], category: "farrier" },
  shoes: { noun: "shoeing", question: "shod", kinds: ["new_shoes", "reset"], maybe: "farrier", category: "farrier" },
  trim: { noun: "trim", question: "trimmed", kinds: ["trim"], maybe: "farrier", category: "farrier" },
  float: { noun: "teeth floating", question: "floated", kinds: ["float"], maybe: "dental", category: "dental" },
  dental: { noun: "dental visit", question: "seen for teeth", kinds: ["float", "dental_exam", "dental"], category: "dental" },
  vet: { noun: "vet visit", question: "seen by the vet", kinds: ["vet_visit"], title: /\bvet\b|veterinar/i },
  medication: { noun: "medication record", question: "given medication", kinds: ["medication"], category: "medicine", title: /medicat|\bmeds\b/i },
  therapy: { noun: "therapy session", question: "given therapy", kinds: ["therapy"], title: /chiro|massage|laser|therapy/i },
  feed: { noun: "feed or supplement note", question: "given a feed change", kinds: ["feed_plan", "supplement", "feed_change"], title: /feed|supplement|ration/i },
};

const SHOT_NAMES = /\b(?:tetanus|eee|wee|sleeping sickness|west nile|wnv|ewt|rabies|influenza|flu|rhino|ehv|herpes|strangles|botulism|potomac|phf|arteritis|anthrax|innovator|[45][ -]way)\b/gi;
/** The vaccines a text names, as whole words only ("week" is not WEE). */
export const shotsIn = (text: string) => vaccinesIn((text.match(SHOT_NAMES) ?? []).join(" "));

/** The vaccine the message names ("rabies", "west nile"). A record must name it too. */
export const namedVaccine = (topic: Topic, message: string) => (topic === "vaccine" ? shotsIn(message) : []);

/** What a farrier or dental entry says was done, when its kind alone does not. */
const SAYS_SO: Partial<Record<Topic, { in: string[]; text: RegExp }>> = {
  shoes: { in: ["trim", "farrier"], text: /\b(?:shod|sho(?:e|es|ed|eing)|resets?|full set|half set|new set|fronts|plates|pads|nail(?:ed|s)?)\b(?! pulled)/i },
  trim: { in: ["farrier", "reset"], text: /\btrim/i },
  float: { in: ["dental", "dental_exam"], text: /\bfloat/i },
};
/** The wider kind a member may mean, or may have saved it as. */
export const WIDER: Partial<Record<Topic, Topic>> = { shoes: "farrier", trim: "farrier", float: "dental" };

const recordText = (r: CareRecord) => `${r.title} ${r.details.product ?? ""}`;

export function recordCounts(r: CareRecord, topic: Topic, vaccines: readonly string[]): boolean {
  const other = SAYS_SO[topic], text = `${r.title} ${r.details.product ?? ""} ${r.details.findings ?? ""}`;
  if (other?.in.includes(r.kind) && other.text.test(text) && !/\b(?:no|not|without|pulled)\b/i.test(text)) return true;
  if (!(SPECS[topic].kinds.includes(r.kind) || (topic === "vet" && r.details.visit !== undefined))) return false;
  return !vaccines.length || shotsIn(recordText(r)).some((v) => vaccines.includes(v));
}

export const vaccineNames = (keys: readonly string[]) => keys.map((k) => vaccineByKey(k)?.name ?? kindLabel(k));

/** A narrower thing inside a kind of care: a record or date must say it, or it is not that. */
const NARROW: Partial<Record<Topic, [RegExp, string][]>> = {
  therapy: [[/\bchiro|\badjust/i, "chiropractic"], [/\bmassage/i, "massage"], [/\blaser/i, "laser therapy"]],
  feed: [[/\bhay\b/i, "hay"], [/\bgrain\b/i, "grain"]],
};
export const narrowOf = (topic: Topic, message: string) => (NARROW[topic] ?? []).filter(([re]) => re.test(message));
export const says = (narrow: readonly [RegExp, string][], text: string) => !narrow.length || narrow.some(([re]) => re.test(text));

/** Is this calendar date about this kind of care? A date a care record made says its kind; otherwise the title and area do. */
export function dateCounts(e: CalendarEntry, topic: Topic, vaccines: readonly string[]): boolean {
  const spec = SPECS[topic];
  if (vaccines.length && !shotsIn(e.title).some((v) => vaccines.includes(v))) return false;
  const saved = e.recordKind ? (e.recordKind === "medication_dose" ? "medication" : e.recordKind) : null;
  // A date saved as a trim that says "full set" is a shoeing.
  if (saved && SAYS_SO[topic]?.in.includes(saved) && SAYS_SO[topic]!.text.test(e.title)) return true;
  // The database keeps one farrier and one dental kind, so those cover every shoeing, trim or float.
  if (saved) return spec.kinds.includes(saved) || spec.maybe === saved || (saved === "farrier" && spec.category === "farrier") || (saved === "dental" && spec.category === "dental");
  if (topic === "vaccine") return !/worm|fecal|egg count/i.test(e.title) && (spec.title!.test(e.title) || shotsIn(e.title).length > 0);
  if (spec.category && spec.category !== "vaccine" && categoryOf({ area: e.area, kind: e.kind, title: e.title }) === spec.category) return true;
  return spec.title?.test(e.title) ?? false;
}
