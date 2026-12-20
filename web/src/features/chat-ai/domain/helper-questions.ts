import type { AreaSlug } from "@/lib/areas";
import type { CareTab } from "@/lib/care-kinds";

// The questions each area helper asks on its own, one at a time, with big tap answers.
// Built from the helper questions in lib/areas.ts (management-areas.json), written for the member's own horses.
// Rules: ask only what is missing or coming due, every question can be skipped, and a skipped or answered
// question is not asked again. Answers with a date write a care record and put the next one on the calendar.

const BARE_4 = 4;
const BARE_5 = 5;
const BARE_6 = 6;
const BARE_7 = 7;
const BARE_8 = 8;
export type When = "spring" | "fall" | "month" | "year" | "lastyear";
export type Effect =
  | { t: "record"; kind: string; product?: string; when: When }
  | { t: "repeat"; kind: string; title: string; days?: number; weeks?: number; months?: number; weekday?: number }
  | { t: "sex"; value: "mare" | "gelding" | "stallion" }
  | { t: "note" }
  | { t: "chat" }
  | { t: "form"; tab?: CareTab; kind?: string };

export type HelperChip = { label: string; effect: Effect; primary?: boolean };

/** Facts the helper checks before asking. Kinds come from lib/care-kinds.ts. */
export type HorseFacts = { sex: string | null; kinds: Set<string>; products: Set<string>; dueKinds: Set<string> };

export type HelperQuestion = {
  key: string; area: AreaSlug; perHorse: boolean;
  /** {horse} is replaced with the horse's call name. */
  text: string;
  why?: string;
  chips: HelperChip[];
  /** Offer "Pick a date": the picked date is used for this record. */
  pickDate?: { kind: string; product?: string };
  /** Ask only when this is true (default: always, until answered or skipped). */
  askIf?: (f: HorseFacts) => boolean;
};

const chat: HelperChip = { label: "Tell the helper", effect: { t: "chat" } };
const note = (label: string, primary = false): HelperChip => ({ label, effect: { t: "note" }, primary });
const no = (k: string) => (f: HorseFacts) => !f.kinds.has(k);
const noProduct = (p: string) => (f: HorseFacts) => !f.products.has(p.toLowerCase());
const notScheduled = (...kinds: string[]) => (f: HorseFacts) => !kinds.some((k) => f.dueKinds.has(k));

export const HELPER_QUESTIONS: HelperQuestion[] = [
  // Horse profiles
  { key: "horses.sex", area: "horses", perHorse: true, text: "Is {horse} a mare, a gelding or a stallion?", askIf: (f) => !f.sex || f.sex === "unknown",
    chips: [{ label: "Mare", effect: { t: "sex", value: "mare" } }, { label: "Gelding", effect: { t: "sex", value: "gelding" } }, { label: "Stallion", effect: { t: "sex", value: "stallion" } }] },
  { key: "horses.job", area: "horses", perHorse: true, text: "What does {horse} do?",
    chips: [note("Barrels"), note("Breakaway"), note("Ranch riding"), note("Retired"), chat] },
  { key: "horses.owner", area: "horses", perHorse: true, text: "Who owns {horse}? Just you, or a partner or client too?", chips: [note("Just me"), note("A partner"), note("A client"), chat] },

  // Health and vet records
  { key: "health.lastvet", area: "health", perHorse: true, text: "When did the vet last see {horse}?", askIf: no("vet_visit"),
    why: "With the last visit on file, the health helper can tell you when a recheck or yearly exam comes up.",
    chips: [{ label: "This month", effect: { t: "record", kind: "vet_visit", when: "month" } }, { label: "Earlier this year", effect: { t: "record", kind: "vet_visit", when: "year" } },
      { label: "Last year", effect: { t: "record", kind: "vet_visit", when: "lastyear" } }],
    pickDate: { kind: "vet_visit" } },
  { key: "health.meds", area: "health", perHorse: true, text: "Is {horse} on any medication right now?", askIf: no("medication"),
    chips: [note("No", true), { label: "Yes, add it", effect: { t: "form", tab: "vet", kind: "medication" } }] },
  { key: "health.allergy", area: "health", perHorse: true, text: "Any allergies or bad reactions to keep on {horse}'s record?", chips: [note("None that I know of"), { label: "Yes, add one", effect: { t: "form", tab: "vet", kind: "note" } }] },

  // Vaccines and deworming
  { key: "vaccines.westnile", area: "vaccines", perHorse: true, text: "When was {horse}'s last West Nile shot?", askIf: noProduct("West Nile"),
    why: "I'll put the next one on the calendar a year later.",
    chips: [{ label: "This spring", effect: { t: "record", kind: "vaccine", product: "West Nile", when: "spring" } }, { label: "Last fall", effect: { t: "record", kind: "vaccine", product: "West Nile", when: "fall" } }, note("Not sure")],
    pickDate: { kind: "vaccine", product: "West Nile" } },
  { key: "vaccines.rabies", area: "vaccines", perHorse: true, text: "When did {horse} last get a rabies shot?", askIf: noProduct("Rabies"),
    chips: [{ label: "This spring", effect: { t: "record", kind: "vaccine", product: "Rabies", when: "spring" } }, { label: "Last fall", effect: { t: "record", kind: "vaccine", product: "Rabies", when: "fall" } }, note("Not sure")],
    pickDate: { kind: "vaccine", product: "Rabies" } },
  { key: "vaccines.deworm", area: "vaccines", perHorse: false, text: "Do you deworm on a schedule, or after a fecal egg count?", chips: [note("On a schedule"), note("After a fecal count"), note("Not sure yet")] },
  { key: "vaccines.lastdeworm", area: "vaccines", perHorse: true, text: "When was {horse} last dewormed?", askIf: no("deworm"),
    chips: [{ label: "This month", effect: { t: "record", kind: "deworm", when: "month" } }, { label: "Earlier this year", effect: { t: "record", kind: "deworm", when: "year" } }, note("Not sure")],
    pickDate: { kind: "deworm" } },

  // Travel (Coggins lives here and shows on the Vaccines tab)
  { key: "travel.coggins", area: "travel", perHorse: true, text: "When was {horse}'s last Coggins test?", askIf: no("coggins"),
    why: "Most shows and state lines need one from the last 12 months. I'll remind you before it runs out.",
    chips: [{ label: "This month", effect: { t: "record", kind: "coggins", when: "month" } }, { label: "Earlier this year", effect: { t: "record", kind: "coggins", when: "year" } }, note("Never had one")],
    pickDate: { kind: "coggins" } },
  { key: "travel.trailer", area: "travel", perHorse: false, text: "When were the trailer tires and floor last checked?",
    chips: [{ label: "Check every 6 months", effect: { t: "repeat", kind: "trailer_check", title: "Check trailer tires and floor", months: 6 }, primary: true }, note("Recently"), note("No trailer")] },

  // Farrier
  { key: "farrier.cycle", area: "farrier", perHorse: true, text: "How many weeks between {horse}'s trims or resets?", askIf: notScheduled("trim", "reset", "new_shoes"),
    why: "I'll put the next visit on the calendar and move it on each time you mark it done.",
    chips: [...[BARE_5, BARE_6, BARE_8].map((w): HelperChip => ({ label: `${w} weeks`, effect: { t: "repeat", kind: "reset", title: "Farrier visit", weeks: w } })), note("Not sure")] },
  { key: "farrier.shod", area: "farrier", perHorse: true, text: "Is {horse} shod all the way around, fronts only, or barefoot?", chips: [note("All around"), note("Fronts only"), note("Barefoot")] },

  // Dental
  { key: "dental.last", area: "dental", perHorse: true, text: "When were {horse}'s teeth last floated?", askIf: (f) => !f.kinds.has("float") && !f.kinds.has("dental_exam"),
    chips: [{ label: "This year", effect: { t: "record", kind: "float", when: "year" } }, { label: "Last year", effect: { t: "record", kind: "float", when: "lastyear" } }, note("Not sure")],
    pickDate: { kind: "float" } },
  { key: "dental.who", area: "dental", perHorse: false, text: "Who does your dental work: your vet or an equine dentist?", chips: [note("My vet"), note("An equine dentist"), note("Not sure")] },

  // Feed
  { key: "feed.morning", area: "feed", perHorse: true, text: "What does {horse} get in the morning?", askIf: no("feed_plan"),
    chips: [{ label: "Add the feeding", effect: { t: "form", tab: "feed", kind: "feed_plan" }, primary: true }, chat] },
  { key: "feed.hay", area: "feed", perHorse: false, text: "Want a reminder to check how much hay is left, every week?",
    chips: [{ label: "Yes, every week", effect: { t: "repeat", kind: "reorder", title: "Check hay and feed stock", weeks: 1 }, primary: true }, note("No thanks")] },
  { key: "feed.special", area: "feed", perHorse: false, text: "Any horse that needs soaked hay or low sugar?", chips: [note("No"), chat] },

  // Barn
  { key: "barn.chores", area: "barn", perHorse: false, text: "Want a daily reminder for morning and night chores?",
    chips: [{ label: "Yes, every day", effect: { t: "repeat", kind: "chores", title: "Morning and night chores", days: 1 }, primary: true }, note("No thanks")] },
  { key: "barn.turnout", area: "barn", perHorse: false, text: "Who turns out with who?", chips: [chat, note("Everyone alone")] },

  // Breeding
  { key: "breeding.mares", area: "breeding", perHorse: false, text: "Are you breeding any mares this year?", chips: [note("Not this year"), chat] },
  { key: "breeding.register", area: "breeding", perHorse: false, text: "Who do you register foals with?", chips: [note("AQHA"), note("APHA"), chat] },

  // Pedigree
  { key: "pedigree.lines", area: "pedigree", perHorse: false, text: "Which bloodlines are you breeding or buying for?", chips: [chat, note("None in particular")] },

  // Training
  { key: "training.today", area: "training", perHorse: true, text: "What did you work on with {horse} today?", chips: [note("Slow work"), note("Pattern"), note("Rest day"), chat] },
  { key: "training.plan", area: "training", perHorse: false, text: "Want a weekly riding plan before your next event?", chips: [chat, note("Not now")] },

  // Lessons
  { key: "lessons.who", area: "lessons", perHorse: false, text: "Do you give lessons, take lessons, or both?", chips: [note("Give"), note("Take"), note("Both"), note("Neither")] },
  { key: "lessons.remind", area: "lessons", perHorse: false, text: "Want a reminder the day before each lesson?", chips: [note("Yes", true), note("No thanks")] },

  // Entries
  { key: "entries.next", area: "entries", perHorse: false, text: "Which events are you looking at next?", chips: [chat, note("None right now")] },
  { key: "entries.division", area: "entries", perHorse: false, text: "Which division do you usually run?", chips: [note("1D"), note("2D"), note("3D"), note("4D"), note("Not barrels")] },

  // Results
  { key: "results.standings", area: "results", perHorse: false, text: "Which standings do you care about?", chips: [note("NBHA district"), note("WPRA"), note("A local series"), chat] },

  // Staff
  { key: "staff.who", area: "staff", perHorse: false, text: "Who helps at the barn, and what does each person do?", chips: [note("Just me"), chat] },
  { key: "staff.weekends", area: "staff", perHorse: false, text: "Who feeds on weekends?", chips: [note("Me"), chat] },

  // Clients
  { key: "clients.board", area: "clients", perHorse: false, text: "Do you board or train horses for other people?", chips: [note("No"), note("Board"), note("Train"), note("Both")] },
  { key: "clients.updates", area: "clients", perHorse: false, text: "Want a reminder to send owners a photo and update every Friday?",
    chips: [{ label: "Yes, Fridays", effect: { t: "repeat", kind: "owner_update", title: "Send owners a photo and update", weeks: 1, weekday: 5 }, primary: true }, note("No thanks")] },

  // Money
  { key: "money.billday", area: "money", perHorse: false, text: "Which day of the month do you bill board?", chips: [note("The 1st"), note("The 15th"), note("I don't bill board")] },
  { key: "money.books", area: "money", perHorse: false, text: "Do you use QuickBooks, Xero or neither?", chips: [note("QuickBooks"), note("Xero"), note("Neither")] },

  // Sales
  { key: "sales.forsale", area: "sales", perHorse: false, text: "Are any horses for sale or lease right now?", chips: [note("No"), chat] },

  // Documents
  { key: "documents.papers", area: "documents", perHorse: true, text: "Want to keep a photo of {horse}'s registration papers here?", askIf: no("document"),
    chips: [{ label: "Add papers", effect: { t: "form", tab: "files", kind: "document" }, primary: true }, note("Not now")] },
  { key: "documents.memberships", area: "documents", perHorse: false, text: "Which memberships do you need to renew this year?", chips: [note("NBHA"), note("WPRA"), note("AQHA"), chat] },

  // Pros
  { key: "providers.emergency", area: "providers", perHorse: false, text: "Who do you call for an emergency after hours?", chips: [chat, note("My regular vet")] },
  { key: "providers.farrier", area: "providers", perHorse: false, text: "Is the same farrier used for every horse?", chips: [note("Yes"), note("No")] },

  // Calendar
  { key: "calendar.early", area: "calendar", perHorse: false, text: "How early do you want reminders?", chips: [note("The day before", true), note("A week before"), note("Both")] },
  { key: "calendar.how", area: "calendar", perHorse: false, text: "Should reminders come in the app, by email, or both?", chips: [note("In the app"), note("By email"), note("Both")] },
];

export const QUESTION_BY_KEY = new Map(HELPER_QUESTIONS.map((q) => [q.key, q]));

/** Areas whose questions show first on Today: the ones that keep horses healthy and legal to haul. */
export const URGENT_AREAS: AreaSlug[] = ["travel", "vaccines", "health", "farrier", "dental", "feed"];

export const fillName = (text: string, horse: string | null) => text.replace(/\{horse\}/g, horse ?? "your horse");

/** Approximate date for an answer like "This spring", in the past of `today`. */
export function whenToDate(when: When, today: string): string {
  const y = Number(today.slice(0, BARE_4));
  const pick = (md: string) => (`${y}-${md}` <= today ? `${y}-${md}` : `${y - 1}-${md}`);
  switch (when) {
    case "spring": return pick("04-15");
    case "fall": return pick("10-15");
    case "month": return today.slice(0, BARE_8) + "01";
    case "year": { const mid = `${y}-${String(Math.max(1, Math.floor(Number(today.slice(BARE_5, BARE_7)) / 2))).padStart(2, "0")}-15`; return mid <= today ? mid : `${y}-01-01`; }
    case "lastyear": return `${y - 1}-06-15`;
  }
}
