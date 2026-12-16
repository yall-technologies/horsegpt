// Chat-style profile setup: the question tree.
// Copied from design-reset/directions/setup-questions.json (lists, levels, registries, business types, role
// questions and combination rules). Lists marked UNKNOWN there stay as they are until checked.
// Rules: one question at a time, chips for every answer, "Skip for now" on every question (skips go to the
// "Add later" list and are never asked again this session), never ask what we already know, at most 8 questions.

export type RoleKey = "rider" | "trainer" | "owner" | "breeder" | "producer" | "farm" | "business" | "fan";
export const ROLE_INFO: { key: RoleKey; label: string; sub: string }[] = [
  { key: "rider", label: "Rider", sub: "I compete or ride" },
  { key: "trainer", label: "Trainer", sub: "I train horses or riders" },
  { key: "owner", label: "Horse owner", sub: "I own horses" },
  { key: "breeder", label: "Breeder", sub: "I breed or stand horses" },
  { key: "producer", label: "Event producer", sub: "I run events" },
  { key: "farm", label: "Farm or ranch", sub: "I have a place" },
  { key: "business", label: "Business", sub: "I serve horse people" },
  { key: "fan", label: "Fan", sub: "I follow the sport" },
];

export const EVENTS = [
  "Barrels", "Poles", "Breakaway", "Tie-down", "Team roping", "Goat tying", "Steer wrestling", "Bronc / bull riding",
  "Cutting", "Reining", "Reined cow horse", "Team penning / Ranch sorting", "Ranch riding / versatility", "English",
  "Trail / pleasure", "Other (type it)",
];

export const ASSOCIATIONS_BY_EVENT: Record<string, string[]> = {
  Barrels: ["NBHA", "WPRA", "AQHA", "APHA", "Local jackpots"],
  Poles: ["NBHA", "AQHA", "APHA", "Local jackpots"],
  Breakaway: ["WPRA", "Local jackpots"],
  "Tie-down": ["PRCA", "Local jackpots"],
  "Team roping": ["USTRC", "PRCA", "Local jackpots"],
  "Steer wrestling": ["PRCA"],
  "Bronc / bull riding": ["PRCA"],
  Cutting: ["NCHA", "AQHA"],
  Reining: ["NRHA", "AQHA", "APHA"],
  "Reined cow horse": ["NRCHA"],
  "Team penning / Ranch sorting": ["USTPA"],
  "Ranch riding / versatility": ["AQHA", "APHA"],
};
export const YOUTH_ASSOCIATIONS = ["NHSRA", "NLBRA"];
export const ALWAYS_ASSOCIATIONS = ["Other (type it)", "None yet"];

export const LEVELS: Record<string, { ask: string; chips: string[]; label: string }> = {
  NBHA: { ask: "Which NBHA division do you usually place in?", chips: ["1D", "2D", "3D", "4D", "Not sure yet"], label: "NBHA division" },
  WPRA: { ask: "WPRA: permit or card?", chips: ["Permit", "Pro card", "Not yet"], label: "WPRA permit or card" },
  AQHA: { ask: "Which AQHA division do you show in?", chips: ["Open", "Amateur", "Select", "Youth", "Not sure"], label: "AQHA division" },
  NRHA: { ask: "Which NRHA status?", chips: ["Professional", "Non Pro", "Youth", "Not sure"], label: "NRHA status" },
  NCHA: { ask: "Which NCHA status?", chips: ["Open", "Non-Pro", "Amateur", "Youth", "Not sure"], label: "NCHA status" },
  USTPA: { ask: "What's your USTPA rider rating?", chips: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Not rated yet"], label: "USTPA rating" },
  USTRC: { ask: "Do you head or heel? You can type your number too.", chips: ["Header", "Heeler", "Both"], label: "USTRC position" },
  PRCA: { ask: "PRCA: permit or card?", chips: ["Permit", "Card", "Not yet"], label: "PRCA permit or card" },
};

export const REGISTRIES = ["AQHA", "APHA", "ApHC", "Jockey Club", "Not registered", "Not sure", "Other (type it)"];
export const BUSINESS_TYPES = ["Vet", "Farrier", "Feed & hay", "Tack & western wear", "Hauling", "Photo / video", "Boarding", "Training facility", "Fencing", "Real estate", "Other (type it)"];

export type Answer = string | string[];
export type Answers = Record<string, Answer>;
export type Ctx = {
  firstName: string; lastName: string; town: string | null; state: string | null; roles: RoleKey[];
  answers: Answers; skipped: string[];
};

export type Question = {
  id: string;
  section: SectionKey;
  ask: (c: Ctx) => string;
  hint?: (c: Ctx) => string | null;
  chips?: (c: Ctx) => string[];
  multi?: boolean;
  typed?: boolean;               // the main answer is typed (chips are shortcuts)
  placeholder?: string;
  followUp?: boolean;            // part of the question before it: not counted toward the 8
  asks: (c: Ctx) => boolean;     // should this question be asked at all
  laterLabel: (c: Ctx) => string; // its row in "Add later" when skipped or over the cap
  prefill?: (c: Ctx) => string[];
};

export type SectionKey = "you" | "riding" | "farm" | "horses" | "breeding" | "training" | "events" | "business" | "fan";
export const SECTION_LABEL: Record<SectionKey, string> = {
  you: "About you", riding: "Riding", farm: "Farm or ranch", horses: "Horses", breeding: "Breeding", training: "Training",
  events: "Events you run", business: "Business", fan: "Following",
};

// ---------- helpers ----------
const has = (c: Ctx, r: RoleKey) => c.roles.includes(r);
const a = (c: Ctx, id: string) => c.answers[id];
const one = (c: Ctx, id: string) => { const v = a(c, id); return Array.isArray(v) ? v[0] : v; };
const list = (c: Ctx, id: string) => { const v = a(c, id); return Array.isArray(v) ? v : v ? [v] : []; };
const done = (c: Ctx, id: string) => a(c, id) !== undefined || c.skipped.includes(id);
export const displayName = (c: Ctx) => `${c.firstName} ${c.lastName}`.trim();

export function farmName(c: Ctx): string | null {
  if (!has(c, "farm")) return null;
  const kind = one(c, "F1");
  if (kind === "No name yet") return null;
  return (one(c, "F1n") as string | undefined)?.trim() || null;
}
const farmOr = (c: Ctx, fallback: string) => farmName(c) ?? fallback;

export function events(c: Ctx): string[] {
  return [...list(c, "R1"), ...list(c, "T2"), ...list(c, "N1")].filter((e) => e !== "Just ride for fun" && e !== "Other (type it)");
}
const eventsKnown = (c: Ctx) => done(c, "R1") || done(c, "T2");
const forFun = (c: Ctx) => list(c, "R1").includes("Just ride for fun");

function associationChips(c: Ctx): string[] {
  const out: string[] = [];
  for (const e of events(c)) for (const x of ASSOCIATIONS_BY_EVENT[e] ?? []) if (!out.includes(x)) out.push(x);
  if (out.length === 0) out.push("NBHA", "WPRA", "AQHA", "PRCA", "Local jackpots");
  return [...out.slice(0, 8), ...ALWAYS_ASSOCIATIONS];
}
export function firstLeveled(c: Ctx): string | null {
  return list(c, "R3").find((x) => LEVELS[x]) ?? null;
}
export function otherLeveled(c: Ctx): string[] {
  const first = firstLeveled(c);
  return list(c, "R3").filter((x) => LEVELS[x] && x !== first);
}
const horseName = (c: Ctx) => (one(c, "O2a") as string | undefined)?.trim() || "your horse";
const ownsHorses = (c: Ctx) => has(c, "owner") || ["Mine: add one now", "Mine: add later", "Both"].includes(one(c, "R5") as string);
const addingHorse = (c: Ctx) => one(c, "O2") === "Yes, add one" || one(c, "R5") === "Mine: add one now";

// Producer setup was 32 taps (design teardown Dec 16). Only offer the sanctioning bodies that match the kinds of
// events picked, and don't ask where events are held when the farm answer already says "Events / arena".
const SANCTION_BY_KIND: Record<string, string[]> = {
  "Barrel races": ["NBHA", "WPRA"], Rodeos: ["PRCA", "WPRA"], Ropings: ["USTRC"], "Sortings / pennings": ["USTPA"], "Horse shows": ["AQHA"],
};
export function sanctionChips(c: Ctx): string[] {
  const picked = list(c, "P2").flatMap((k) => SANCTION_BY_KIND[k] ?? []);
  const base = picked.length ? [...new Set(picked)] : ["NBHA", "WPRA", "PRCA", "AQHA", "USTPA", "USTRC"];
  return [...base, "Not sanctioned (jackpot)", "Other (type it)"];
}
export const heldAtFarm = (c: Ctx) => has(c, "farm") && Boolean(farmName(c)) && list(c, "F2").includes("Events / arena");

// ---------- the questions, in the order they are asked ----------
// 0 who the account is for, 1 identity (farm name, then compete name), 2 events, 3 associations and one level,
// then the top question of each other role, then horses, then the rest. Over 8 goes to "Add later".
export const QUESTIONS: Question[] = [
  { id: "R0", section: "you", followUp: true, asks: (c) => has(c, "rider"),
    ask: () => "First, who is this account for?",
    hint: () => "Riders 13 to 17 sign up like everyone else. The parent path is for riders under 13.",
    chips: () => ["I'm signing up for myself", "I'm a parent setting up my child's account"],
    laterLabel: () => "Who this account is for" },
  { id: "F1", section: "farm", asks: (c) => has(c, "farm"),
    ask: () => "Does your farm or ranch have its own name, or is it named after you?",
    chips: () => ["It has its own name", "It's named after me", "No name yet"],
    laterLabel: () => "Farm or ranch name" },
  { id: "F1n", section: "farm", followUp: true, typed: true, placeholder: "Farm or ranch name",
    asks: (c) => has(c, "farm") && ["It has its own name", "It's named after me"].includes(one(c, "F1") as string),
    ask: () => "What's it called?",
    chips: (c) => one(c, "F1") === "It's named after me" ? [`${c.lastName} Ranch`, `${c.lastName} Farm`] : [],
    laterLabel: () => "Farm or ranch name" },
  { id: "R1", section: "riding", multi: true, asks: (c) => has(c, "rider"),
    ask: () => "Which events do you run?", hint: () => "Pick any.",
    chips: () => [...EVENTS.slice(0, -1), "Just ride for fun", "Other (type it)"],
    laterLabel: () => "Events you run" },
  { id: "R2", section: "you", asks: (c) => has(c, "rider") && !forFun(c),
    ask: (c) => farmName(c) ? `Is ‘${farmName(c)}’ the name you compete under, or do you compete under your own name?` : `Is ‘${displayName(c)}’ the name you compete under?`,
    chips: (c) => farmName(c) ? ["My own name", farmName(c)!, "A different name"] : ["Yes, that's it", "A different name"],
    laterLabel: () => "Name you compete under" },
  { id: "R2n", section: "you", followUp: true, typed: true, placeholder: "Announced name",
    asks: (c) => one(c, "R2") === "A different name", ask: () => "What name are you announced under?",
    laterLabel: () => "Name you compete under" },
  { id: "T2", section: "training", multi: true, asks: (c) => has(c, "trainer") && !eventsKnown(c),
    ask: () => "What do you train for?", hint: () => "Pick any.", chips: () => EVENTS, laterLabel: () => "What you train for" },
  { id: "R3", section: "riding", multi: true, asks: (c) => (has(c, "rider") && !forFun(c)) || (has(c, "trainer") && !has(c, "rider")),
    ask: (c) => one(c, "R2") === "My own name" || one(c, "R2") === "Yes, that's it" ? `Got it, you compete as ${displayName(c)}. Which associations do you run with?` : "Which associations do you run with?",
    hint: (c) => events(c).length ? `Pick any. Picked from your events: ${events(c).join(", ")}.` : "Pick any.",
    chips: (c) => associationChips(c), laterLabel: () => "Associations" },
  { id: "R4", section: "riding", asks: (c) => Boolean(firstLeveled(c)),
    ask: (c) => LEVELS[firstLeveled(c)!].ask, chips: (c) => LEVELS[firstLeveled(c)!].chips,
    laterLabel: (c) => firstLeveled(c) ? LEVELS[firstLeveled(c)!].label : "Division or level" },
  // top question of each other role
  { id: "B1", section: "breeding", asks: (c) => has(c, "breeder"),
    ask: () => "Do you stand stallions, or breed your own mares?",
    chips: () => ["Stand stallions", "Breed my mares", "Both", "Raise and sell young horses"], laterLabel: () => "Breeding program" },
  { id: "T1", section: "training", asks: (c) => has(c, "trainer"),
    ask: () => "Do you take outside horses?", chips: () => ["Yes, open to the public", "Private, by invite", "No, just my own"],
    laterLabel: () => "Outside horses" },
  { id: "P1", section: "events", typed: true, placeholder: "Event or series name", asks: (c) => has(c, "producer"),
    ask: () => "What's your event or series called?", laterLabel: () => "Event or series name" },
  { id: "X1", section: "business", multi: true, asks: (c) => has(c, "business"),
    ask: () => "What kind of business?", hint: () => "Pick any.", chips: () => BUSINESS_TYPES, laterLabel: () => "Kind of business" },
  { id: "N1", section: "fan", multi: true, asks: (c) => has(c, "fan") && !eventsKnown(c),
    ask: () => "What do you like to follow?", hint: () => "Pick any.", chips: () => EVENTS, laterLabel: () => "What you follow" },
  // horses
  { id: "O1", section: "horses", asks: (c) => has(c, "owner"),
    ask: () => "How many horses do you have?", chips: () => ["1", "2-5", "6-15", "16+"], laterLabel: () => "How many horses" },
  { id: "R5", section: "horses", asks: (c) => has(c, "rider") && !has(c, "owner"),
    ask: () => "Do you ride your own horses? You can add one now.",
    chips: () => ["Mine: add one now", "Mine: add later", "Other people's", "Both"], laterLabel: () => "Horses you ride" },
  { id: "O2", section: "horses", asks: (c) => has(c, "owner") || one(c, "R5") === "Both",
    ask: () => "Add your first horse now?", chips: () => ["Yes, add one", "Later"], laterLabel: () => "Your first horse" },
  { id: "O2a", section: "horses", followUp: true, typed: true, placeholder: "Horse's name", asks: (c) => addingHorse(c),
    ask: () => "What's the horse's name? Registered name or barn name both work.", laterLabel: () => "Your first horse" },
  { id: "O2b", section: "horses", followUp: true, asks: (c) => addingHorse(c) && Boolean(one(c, "O2a")),
    ask: () => "Is that the registered name or the barn name?", chips: () => ["Registered name", "Barn name", "Not registered"],
    laterLabel: (c) => `Registered or barn name for ${horseName(c)}` },
  { id: "O2c", section: "horses", followUp: true, asks: (c) => addingHorse(c) && one(c, "O2b") === "Registered name",
    ask: () => "Which registry?", chips: () => REGISTRIES, laterLabel: (c) => `Registry for ${horseName(c)}` },
  { id: "O3", section: "horses", followUp: true, asks: (c) => addingHorse(c) && Boolean(one(c, "O2a")) && !has(c, "farm"),
    ask: (c) => `Where does ${horseName(c)} live?`,
    chips: () => ["At home", "Boarded elsewhere", "With a trainer"], laterLabel: (c) => `Where ${horseName(c)} lives` },
  // the rest
  { id: "F2", section: "farm", multi: true, asks: (c) => has(c, "farm"),
    ask: (c) => `What happens at ${farmOr(c, "your place")}?`, hint: () => "Pick any.",
    chips: () => ["Our own horses", "Training", "Breeding", "Boarding", "Lessons", "Events / arena", "Cattle"],
    prefill: (c) => [has(c, "trainer") && "Training", has(c, "breeder") && "Breeding", has(c, "producer") && "Events / arena"].filter(Boolean) as string[],
    laterLabel: (c) => `What happens at ${farmOr(c, "your place")}` },
  { id: "F3", section: "farm", asks: (c) => has(c, "farm") && Boolean(c.town),
    ask: (c) => `Is ${farmOr(c, "your place")} in ${c.town}?`, chips: () => ["Yes", "Different town"],
    laterLabel: (c) => `Town for ${farmOr(c, "your place")}` },
  { id: "F3n", section: "farm", followUp: true, typed: true, placeholder: "Town", asks: (c) => one(c, "F3") === "Different town",
    ask: () => "Which town?", laterLabel: (c) => `Town for ${farmOr(c, "your place")}` },
  { id: "F4", section: "farm", asks: (c) => has(c, "farm"),
    ask: (c) => `Should members be able to find ${farmOr(c, "your place")} on HorseGPT?`, chips: () => ["Yes, members can find it", "No, keep it private"],
    laterLabel: (c) => `Who can find ${farmOr(c, "your place")}` },
  { id: "B2", section: "breeding", typed: true, placeholder: "Stallion's name", asks: (c) => ["Stand stallions", "Both"].includes(one(c, "B1") as string),
    ask: () => "Add your stallion? Name is enough for now.", laterLabel: () => "Your stallion" },
  { id: "B3", section: "breeding", followUp: true, asks: (c) => Boolean(one(c, "B2")),
    ask: () => "Where does he stand?", chips: (c) => [...(farmName(c) ? [`At ${farmName(c)}`] : []), "Another farm (type it)"],
    laterLabel: () => "Where your stallion stands" },
  { id: "B4", section: "breeding", typed: true, multi: true, placeholder: "Sire lines, separated by commas", asks: (c) => has(c, "breeder"),
    ask: () => "Which bloodlines do you breed for?", laterLabel: () => "Bloodlines you breed for" },
  { id: "T3", section: "training", multi: true, asks: (c) => has(c, "trainer") && one(c, "T1") !== "No, just my own",
    ask: () => "What do you offer?", hint: () => "Pick any.",
    chips: () => ["Starting colts", "Finishing / tune-ups", "Lessons", "Clinics", "Sale horses"], laterLabel: () => "Training services" },
  { id: "T4", section: "training", asks: (c) => has(c, "trainer"),
    ask: (c) => farmName(c) ? `Do you train out of ${farmName(c)}?` : "Do you train under your own name or a program name?",
    chips: (c) => farmName(c) ? [`Out of ${farmName(c)}`, "My own name", "A program name"] : ["My own name", "A program name"],
    laterLabel: () => "Training program name" },
  { id: "P2", section: "events", multi: true, asks: (c) => has(c, "producer"),
    ask: () => "What kind of events?", hint: () => "Pick any.",
    chips: () => ["Barrel races", "Rodeos", "Ropings", "Sortings / pennings", "Horse shows", "Clinics", "Sales"], laterLabel: () => "Kind of events" },
  { id: "P3", section: "events", multi: true, asks: (c) => has(c, "producer"),
    ask: () => "Sanctioned by anyone?", hint: () => "Pick any.",
    chips: (c) => sanctionChips(c), laterLabel: () => "Sanctioned by" },
  { id: "P4", section: "events", asks: (c) => has(c, "producer") && !heldAtFarm(c),
    ask: () => "Where are they held?", chips: (c) => [...(farmName(c) ? [`At ${farmName(c)}`] : []), "Another arena (type it)", "It moves around"],
    laterLabel: () => "Where your events are held" },
  { id: "X2", section: "business", typed: true, placeholder: "Business name", asks: (c) => has(c, "business"),
    ask: (c) => farmName(c) ? `Is the business also ${farmName(c)}?` : "What's the business called?",
    chips: (c) => farmName(c) ? ["Yes, same name", "Different name"] : [], laterLabel: () => "Business name" },
  { id: "X2n", section: "business", followUp: true, typed: true, placeholder: "Business name", asks: (c) => one(c, "X2") === "Different name",
    ask: () => "What's the business called?", laterLabel: () => "Business name" },
  { id: "X3", section: "business", asks: (c) => list(c, "X1").some((t) => ["Vet", "Farrier", "Hauling", "Photo / video"].includes(t)),
    ask: () => "Do you go to the horses, or do they come to you?", chips: () => ["I go to them", "They come to us", "Both"],
    laterLabel: () => "Go to horses or they come to you" },
  { id: "X4", section: "business", asks: (c) => has(c, "business"),
    ask: () => "What area do you cover?", chips: () => ["About 50 miles", "My state", "Several states", "Nationwide / online"],
    laterLabel: () => "Area you cover" },
  { id: "N2", section: "fan", typed: true, multi: true, placeholder: "Riders, horses or events", asks: (c) => has(c, "fan"),
    ask: () => "Any riders, horses or events you follow?", laterLabel: () => "Riders, horses and events you follow" },
  { id: "N3", section: "fan", asks: (c) => has(c, "fan"),
    ask: () => "Want a heads-up when they compete?", chips: () => ["Yes", "No thanks"], laterLabel: () => "Heads-up when they compete" },
];

export const CAP = 8;

// Next question to ask, the count so far, and the rough total ("Question 4 of about 7").
// prefer: a question the person asked to answer from the "Add later" list (asked next, even past the cap).
export function plan(c: Ctx, opts: { prefer?: string | null; finishing?: boolean } = {}) {
  const eligible = QUESTIONS.filter((q) => q.asks(c));
  let counted = 0;
  let next: Question | null = null;
  const later: Question[] = [];
  const preferred = opts.prefer ? eligible.find((q) => q.id === opts.prefer && !done(c, q.id)) : undefined;
  for (const q of eligible) {
    if (done(c, q.id)) {
      if (!q.followUp) counted++;
      if (c.skipped.includes(q.id)) later.push(q);
      continue;
    }
    if (!opts.finishing && !next && !preferred && (q.followUp || counted < CAP)) { next = q; continue; }
    if (!q.followUp) later.push(q);
  }
  if (preferred && !opts.finishing) next = preferred;
  const total = Math.max(1, Math.min(CAP, eligible.filter((q) => !q.followUp).length));
  const position = Math.max(1, Math.min(total, counted + (next && !next.followUp ? 1 : 0)));
  // Over-cap and skipped questions, and other associations' levels, are offered on the review as "Add later".
  const rows: { label: string; id: string | null }[] = [];
  for (const q of later) if (q.id !== next?.id && !rows.some((r) => r.label === q.laterLabel(c))) rows.push({ label: q.laterLabel(c), id: q.id });
  for (const x of otherLeveled(c)) rows.push({ label: LEVELS[x].label, id: null });
  if (ownsHorses(c)) rows.push({ label: "More horses", id: null });
  return { next, position, total, later: rows };
}

export const answerText = (v: Answer | undefined) => (v === undefined ? null : Array.isArray(v) ? v.join(", ") : v);

// The profile as it fills in, by section (right-hand panel and the review).
export function summary(c: Ctx): { key: SectionKey; rows: [string, string | null][] }[] {
  const t = (id: string) => answerText(c.answers[id]) ?? (c.skipped.includes(id) ? "Add later" : null);
  const out: { key: SectionKey; rows: [string, string | null][] }[] = [];
  const competes = one(c, "R2") === "A different name" ? t("R2n") : one(c, "R2") === "Yes, that's it" || one(c, "R2") === "My own name" ? `Own name, ${displayName(c)}` : t("R2");
  out.push({ key: "you", rows: [
    ["Name", displayName(c)],
    ...(has(c, "rider") ? [["Competes as", competes] as [string, string | null]] : []),
    ["Home", [c.town, c.state].filter(Boolean).join(", ") || null],
    ...(one(c, "R0") === "I'm a parent setting up my child's account" ? [["Account", "Parent-managed (under 13)"] as [string, string | null]] : []),
  ] });
  if (has(c, "rider") || has(c, "trainer")) {
    const lvl = firstLeveled(c);
    out.push({ key: "riding", rows: [
      ["Events", forFun(c) ? "Just ride for fun" : answerText([...list(c, "R1"), ...list(c, "T2")].filter((x) => x !== "Other (type it)")) || t("R1") || t("T2")],
      ["Associations", t("R3")],
      ...(lvl ? [[LEVELS[lvl].label, t("R4")] as [string, string | null]] : []),
      ...(has(c, "rider") && !has(c, "owner") ? [["Horses you ride", String(one(c, "R5") ?? "").startsWith("Mine") ? "Your own" : t("R5")] as [string, string | null]] : []),
    ] });
  }
  if (has(c, "farm")) out.push({ key: "farm", rows: [
    // Only a typed name is a name: a chip like "It has its own name" must never show as the farm's name.
    ["Name", farmName(c) ?? (one(c, "F1") ? "No name yet" : t("F1"))],
    ["What happens there", t("F2")],
    ["Town", one(c, "F3") === "Different town" ? t("F3n") : one(c, "F3") === "Yes" ? `${[c.town, c.state].filter(Boolean).join(", ")} (your home town)` : t("F3")],
    ["Who can find it", one(c, "F4") === "Yes, members can find it" ? "Members" : one(c, "F4") ? "Only you (private)" : t("F4")],
  ] });
  if (has(c, "breeder")) out.push({ key: "breeding", rows: [["Program", t("B1")], ["Stallion", t("B2")], ["Stands at", t("B3")], ["Bloodlines", t("B4")]] });
  if (has(c, "trainer")) out.push({ key: "training", rows: [["Outside horses", t("T1")], ["Services", t("T3")], ["Trains as", t("T4")]] });
  if (has(c, "owner") || addingHorse(c) || has(c, "rider")) {
    const h = one(c, "O2a");
    out.push({ key: "horses", rows: [
      ...(has(c, "owner") ? [["How many", t("O1")] as [string, string | null]] : []),
      ["First horse", h ? [h, answerText(a(c, "O2b")), answerText(a(c, "O2c")), farmName(c) ? `lives at ${farmName(c)}` : answerText(a(c, "O3"))].filter(Boolean).join(" · ") : t("O2") ?? t("O2a")],
    ] });
  }
  if (has(c, "producer")) out.push({ key: "events", rows: [["Name", t("P1")], ["Kind", t("P2")], ["Sanctioned by", t("P3")], ["Held at", heldAtFarm(c) ? `At ${farmName(c)}` : t("P4")]] });
  if (has(c, "business")) out.push({ key: "business", rows: [
    ["Kind", t("X1")], ["Name", one(c, "X2") === "Yes, same name" ? farmName(c) : one(c, "X2") === "Different name" ? t("X2n") : t("X2")],
    ...(done(c, "X3") ? [["Works", t("X3")] as [string, string | null]] : []), ["Area", t("X4")],
  ] });
  if (has(c, "fan")) out.push({ key: "fan", rows: [["Follows", answerText(events(c)) || t("N1")], ["Favorites", t("N2")], ["Heads-up", t("N3")]] });
  return out;
}

export function sectionQuestionIds(key: SectionKey) {
  return QUESTIONS.filter((q) => q.section === key).map((q) => q.id);
}

export function filledCount(c: Ctx) {
  return Object.keys(c.answers).length;
}
