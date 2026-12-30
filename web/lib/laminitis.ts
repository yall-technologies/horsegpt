// Laminitis and metabolic risk checklist. A simple score from signs and risk factors that adds up to one of four
// levels and says what to do next. It is NOT a diagnosis. Laminitis can cripple a horse in hours, so any sign of
// foot pain means call the vet. Pure logic: runs in the browser and in unit tests. The wording is ours.

export const LAMINITIS_SOURCES: { label: string; href: string }[] = [
  { label: "Equine Endocrinology Group: PPID (2021) and equine metabolic syndrome (2022) recommendations", href: "https://sites.tufts.edu/equineendogroup/" },
  { label: "University of Minnesota Extension: grazing horses prone to laminitis", href: "https://extension.umn.edu/horse-nutrition/grazing-horses-prone-laminitis" },
  { label: "Penn State Extension: sugars in spring and fall pastures", href: "https://extension.psu.edu/sugars-in-spring-and-fall-pastures" },
  { label: "The Horse: the Obel grading system for describing laminitis", href: "https://thehorse.com/114874/" },
  { label: "Manitoba Agriculture: laminitis, a serious, crippling disease of horses", href: "https://www.manitoba.ca/agriculture/animal-health-and-welfare/animal-health/laminitis-a-serious-crippling-disease-of-horses.html" },
];

/** Where each number or rule comes from, and how sure we are of it. */
export const LAMINITIS_NUMBER_SOURCES: { supports: string; label: string; href: string; status: string }[] = [
  { supports: "Obel grades 1 to 4 (Obel's 1948 scale, as described by The Horse)", label: "The Horse: the Obel grading system", href: "https://thehorse.com/114874/", status: "checked 2026-12-16 (as The Horse describes it, not Obel's own paper)" },
  { supports: "Sugar in grass is highest after a hard freeze and when temperatures fall below 40 F; sunny days with cool nights raise it; drought stress raises it; peak in late afternoon, lowest in early morning; grazing for susceptible horses between 3 a.m. and 10 a.m.; the lower 3 to 4 inches hold the most sugar",
    label: "University of Minnesota Extension: grazing horses prone to laminitis", href: "https://extension.umn.edu/horse-nutrition/grazing-horses-prone-laminitis", status: "checked 2026-12-16" },
  { supports: "Bright sunny days followed by cool nights make plants collect very high sugar; overnight lows of 40 to 45 F stop the plant using its sugar overnight; lowest at sunrise",
    label: "Penn State Extension: sugars in spring and fall pastures", href: "https://extension.psu.edu/sugars-in-spring-and-fall-pastures", status: "checked 2026-12-16" },
  { supports: "Equine Endocrinology Group recommendations: PPID 2021, EMS 2022 (the newest the group lists on its site as of 2026-12-16)",
    label: "Equine Endocrinology Group (Tufts)", href: "https://sites.tufts.edu/equineendogroup/", status: "checked 2026-12-16: the page lists the 2021 and 2022 documents" },
  { supports: "ACTH reference interval 2 to 10 pmol/L applies outside the fall; in the fall months values run about 2 times higher, so results need adjusting; test insulin and glucose together; dynamic (oral sugar) testing for EMS when a resting result is normal in a horse with signs",
    label: "University of Guelph Animal Health Laboratory: PPID and EMS testing (lab note 56)", href: "https://www.uoguelph.ca/ahl/system/files/AHLLabNote56EquinePPIDEMStesting.pdf", status: "checked 2026-12-16" },
  { supports: "A horse that got into grain is a call to the vet right away, before any signs",
    label: "Manitoba Agriculture: laminitis", href: "https://www.manitoba.ca/agriculture/animal-health-and-welfare/animal-health/laminitis-a-serious-crippling-disease-of-horses.html", status: "checked 2026-12-26" },
  { supports: "The 12 months between endocrine tests and the 2-days-in-a-row hoof-heat rule are our reminders, not from a source", label: "Equine Endocrinology Group", href: "https://sites.tufts.edu/equineendogroup/", status: "our own reminder, not a published rule" },
];

// ---------------------------------------------------------------- Obel lameness grade
export type ObelGrade = { grade: 1 | 2 | 3 | 4; title: string; looks: string; test: string; action: string };
export const OBEL: ObelGrade[] = [
  { grade: 1, title: "Grade 1", looks: "Shifts weight from one foot to the other, or keeps picking feet up. At a trot you may see a short stride.", test: "Watch the horse stand for a minute.", action: "Call your vet today. Do not wait to see if it passes." },
  { grade: 2, title: "Grade 2", looks: "Moves willingly at a walk and trot, but with a short, stabbing stride. A foot can be lifted without trouble.", test: "Walk a few steps on a firm, flat surface.", action: "Call your vet today and keep your horse on soft footing." },
  { grade: 3, title: "Grade 3", looks: "Moves reluctantly and fights you when you try to lift a foot, the sore one or the opposite one.", test: "Do not make the horse walk. Look at how it stands.", action: "Call your vet now. This horse is in real pain." },
  { grade: 4, title: "Grade 4", looks: "Very unwilling or refuses to move at all.", test: "Do not make the horse move.", action: "Call your vet now. Keep the horse on soft footing and do not move it unless your vet says to." },
];
export const obelFor = (g: number) => OBEL.find((o) => o.grade === g) ?? null;

// ---------------------------------------------------------------- daily digital pulse and hoof heat, per foot
export type Foot = "lf" | "rf" | "lh" | "rh";
export const FEET: { key: Foot; label: string }[] = [{ key: "lf", label: "Left front" }, { key: "rf", label: "Right front" }, { key: "lh", label: "Left hind" }, { key: "rh", label: "Right hind" }];
export type PulseLevel = "normal" | "strong" | "bounding";
export type HeatLevel = "normal" | "warm" | "hot";
export type FootRead = { pulse?: PulseLevel; heat?: HeatLevel };
export type FootLog = Partial<Record<Foot, FootRead>>;
const PULSE_SCORE: Record<PulseLevel, number> = { normal: 0, strong: 1, bounding: 2 };
const HEAT_SCORE: Record<HeatLevel, number> = { normal: 0, warm: 1, hot: 2 };
/** One number per foot for the chart: pulse plus heat, 0 (nothing) to 4 (pounding and hot). Our scale. */
export const footScore = (r: FootRead | undefined) => (r ? (r.pulse ? PULSE_SCORE[r.pulse] : 0) + (r.heat ? HEAT_SCORE[r.heat] : 0) : null);

export type FootNote = { level: "watch" | "call"; text: string };
/** Every foot check saved on one day as one: the strongest pulse and most heat written down for each foot. A later check of another foot never hides a hot one. */
export function dayFeet(logs: { date: string; feet: FootLog }[], date: string): FootLog | undefined {
  const day = logs.filter((l) => l.date === date);
  if (!day.length) return undefined;
  return Object.fromEntries(FEET.flatMap(({ key }) => {
    const reads = day.flatMap((l) => l.feet[key] ?? []);
    const pulse = reads.flatMap((r) => r.pulse ?? []).sort((a, b) => PULSE_SCORE[b] - PULSE_SCORE[a])[0], heat = reads.flatMap((r) => r.heat ?? []).sort((a, b) => HEAT_SCORE[b] - HEAT_SCORE[a])[0];
    return reads.length ? [[key, { pulse, heat }]] : [];
  }));
}

/** What a day's foot log says. A bounding pulse or a hot hoof is a call-the-vet sign; the same warm or strong foot two days in a row is too. */
export function footFlags(today: FootLog, yesterday?: FootLog): FootNote[] {
  const out: FootNote[] = [];
  for (const f of FEET) {
    const t = today[f.key]; if (!t) continue;
    const y = yesterday?.[f.key];
    if (t.pulse === "bounding" || t.heat === "hot") out.push({ level: "call", text: `${f.label}: ${t.pulse === "bounding" ? "pounding pulse" : "hot hoof"}. Call your vet now.` });
    else if ((t.pulse === "strong" || t.heat === "warm") && y && (y.pulse === "strong" || y.pulse === "bounding" || y.heat === "warm" || y.heat === "hot"))
      out.push({ level: "call", text: `${f.label}: still stronger or warmer than normal after yesterday. Call your vet today.` });
    else if (t.pulse === "strong" || t.heat === "warm") out.push({ level: "watch", text: `${f.label}: a bit stronger or warmer. Check again in a few hours and tomorrow.` });
  }
  return out;
}

export const FEET_CALM = "Nothing stronger or warmer than normal in what was checked.";
/** The feet a check left out or only half read, so a calm result never speaks for them. */
export const feetLeftOut = (log: FootLog) => FEET.filter((f) => !log[f.key]?.pulse || !log[f.key]?.heat).map((f) => f.label);

// ---------------------------------------------------------------- grazing risk helper
export type GrazeInput = {
  month: number;            // 1 to 12
  lowF: number | null;      // last night's low in F
  sunny: boolean;           // bright sun today
  hardFreeze: boolean;      // a hard freeze in the last day or two
  drought: boolean;         // dry, stressed grass
  newGrowth: boolean;       // lush spring growth or regrowth
  hour: number;             // 0 to 23, the hour the horse would graze
};
export type GrazeRisk = { level: "lower" | "caution" | "high"; points: number; reasons: string[]; bestWindow: string };

/** How risky it is to turn a laminitis-prone horse out on grass right now. Rules from the extension pages in LAMINITIS_NUMBER_SOURCES. */
export function grazingRisk(i: GrazeInput): GrazeRisk {
  let p = 0; const reasons: string[] = [];
  if (i.hardFreeze) { p += 3; reasons.push("A hard freeze: sugar in the grass is highest after one."); }
  if (i.lowF != null && i.lowF < 40) { p += 2; reasons.push(`Last night fell to ${i.lowF} °F (under 40): the grass keeps its sugar.`); }
  else if (i.lowF != null && i.lowF <= 45) { p += 1; reasons.push(`Last night fell to ${i.lowF} °F (40 to 45): the plant stops using its sugar overnight.`); }
  if (i.sunny && i.lowF != null && i.lowF <= 45) { p += 2; reasons.push("Bright sun after a cool night is the worst mix: the grass makes sugar by day and keeps it by night."); }
  else if (i.sunny) { p += 1; reasons.push("Sunny: grass makes sugar in sunshine."); }
  if (i.drought) { p += 2; reasons.push("Dry, stressed grass collects sugar."); }
  if (i.newGrowth) { p += 1; reasons.push("Young, fast growth is higher in sugar."); }
  if ([3, 4, 5, 9, 10, 11].includes(i.month)) { p += 1; reasons.push("Spring and fall: cool nights and sunny days are common."); }
  const early = i.hour >= 3 && i.hour < 10, late = i.hour >= 14 && i.hour < 20;
  if (late) { p += 2; reasons.push("Late afternoon is when grass sugar peaks."); }
  else if (!early) { p += 1; reasons.push("Outside the early morning, when grass sugar is lowest."); }
  else reasons.push("Early morning, when grass sugar is lowest.");
  const level = p >= 6 ? "high" : p >= 3 ? "caution" : "lower";
  return { level, points: p, reasons, bestWindow: "Between 3 a.m. and 10 a.m. is the lowest-sugar time of day for grazing." };
}

export const GRAZING_TIPS = [
  "Graze susceptible horses between 3 a.m. and 10 a.m. when plant sugars are lower.",
  "Graze less in cool, sunny stretches. Cloudy, warm or night hours are better.",
  "Don't let grass get grazed short: the lowest 3 to 4 inches of the plant hold the most sugar.",
  "Shaded areas may build less sugar.",
  "Avoid pasture with lots of seed heads, and avoid grazing stressed (dry) grass.",
  "Consider a grazing muzzle or a dry lot.",
];

// ---------------------------------------------------------------- EMS and PPID testing guide
export const ENDO_GUIDE = {
  intro: "Two hormone conditions are behind most cases of laminitis that is not from an injury or a feed accident: equine metabolic syndrome (EMS, or insulin resistance) and Cushing's disease (PPID). Both are found with blood tests. Ask your vet.",
  ppid: [
    "Signs: a long or curly coat, trouble shedding in summer, lost muscle along the topline, a pot belly, drinking and peeing more, and repeated hoof trouble. It is most common in older horses.",
    "Test: a blood test for ACTH. The result needs to be read with the season in mind: in the fall months ACTH normally runs about twice as high, so your vet reads it differently.",
    "Ask your vet which test fits and when to repeat it.",
  ],
  ems: [
    "Signs: easy keeper, cresty neck, fat pads, a history of laminitis, a horse that stays heavy on little feed.",
    "Test: a blood test for insulin (and glucose together), taken when the horse has not had grain for several hours. If the first result looks normal but the horse has signs, your vet may do a dynamic test, such as the oral sugar test.",
    "Ask your vet about fasting rules and the timing: some medicine and stress change the result.",
  ],
  note: "These tests and cut-offs change as research changes. The Equine Endocrinology Group is the vets' group that sets them. The newest documents on its site (checked 2026-12-16) are from 2021 (PPID) and 2022 (EMS).",
};

export const TEST_REMINDER_MONTHS = 12;
/** Months since the last endocrine blood test (YYYY-MM-DD dates). Null if never. */
export function monthsSince(on: string | null | undefined, today: string): number | null {
  if (!on || !/^\d{4}-\d{2}-\d{2}$/.test(on)) return null;
  const a = new Date(`${on}T12:00:00Z`), b = new Date(`${today}T12:00:00Z`);
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth()) - (b.getUTCDate() < a.getUTCDate() ? 1 : 0);
}
/** A plain reminder when a horse at risk has no endocrine blood test on file for 12 months. Our rule. */
export function testReminder(lastTestOn: string | null | undefined, today: string, atRisk: boolean): { due: boolean; words: string } {
  const m = monthsSince(lastTestOn, today);
  if (m == null) return { due: atRisk, words: atRisk ? "No EMS or Cushing's blood test is saved for this horse. Ask your vet about testing." : "No EMS or Cushing's blood test is saved for this horse." };
  if (m >= TEST_REMINDER_MONTHS) return { due: true, words: `The last EMS or Cushing's blood test saved was ${m} months ago. Ask your vet if it is time to test again. If you test in the fall, tell your vet: ACTH runs higher then.` };
  return { due: false, words: `Last EMS or Cushing's blood test saved: ${m} month${m === 1 ? "" : "s"} ago.` };
}

// ---------------------------------------------------------------- saved checks
/** What a saved checklist holds (care record kind lameness_check, details). */
export type SavedCheck = { signs: string[]; risks: string[]; level: Level; score: number; obel?: number; endocrineTestedOn?: string; note?: string };
export const LEVEL_WORDS: Record<Level, string> = { none: "Nothing ticked", low: "No signs ticked", watch: "Higher risk", high: "Call the vet today", now: "Call the vet now" };
export function toSavedCheck(d: Record<string, unknown> | null | undefined): SavedCheck | null {
  const x = d ?? {};
  if (x.tool !== "laminitis_check") return null;
  const lv = x.level;
  if (lv !== "none" && lv !== "low" && lv !== "watch" && lv !== "high" && lv !== "now") return null;
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((i): i is string => typeof i === "string") : []);
  const ob = typeof x.obel === "number" && x.obel >= 1 && x.obel <= 4 ? x.obel : undefined;
  // Older saved checks said "low" even with nothing ticked.
  const empty = nothingTicked(ids(x.signs).length + ids(x.risks).length, ob ?? 0);
  return { signs: ids(x.signs), risks: ids(x.risks), level: empty ? "none" : lv, score: typeof x.score === "number" ? x.score : 0, obel: ob,
    endocrineTestedOn: typeof x.endocrine_tested_on === "string" ? x.endocrine_tested_on : undefined, note: typeof x.note === "string" ? x.note : undefined };
}
/** What the member reads after saving. An empty check is saved too, and says so. */
export const savedWords = (horse: string, r: Pick<Result, "level" | "title">) =>
  (r.level === "none" ? "Check saved, with nothing ticked." : `Check saved to ${horse}'s record: ${r.title}.`);
/** Compare two saved checks: what changed. */
export function compareChecks(older: SavedCheck, newer: SavedCheck): string[] {
  const out: string[] = [];
  const label = (id: string) => [...SIGNS, ...RISKS].find((i) => i.id === id)?.label ?? id;
  for (const id of newer.signs) if (!older.signs.includes(id)) out.push(`New sign: ${label(id)}`);
  for (const id of older.signs) if (!newer.signs.includes(id)) out.push(`Sign gone: ${label(id)}`);
  for (const id of newer.risks) if (!older.risks.includes(id)) out.push(`New risk: ${label(id)}`);
  for (const id of older.risks) if (!newer.risks.includes(id)) out.push(`Risk gone: ${label(id)}`);
  if (older.level !== newer.level) out.push(`Result changed: ${LEVEL_WORDS[older.level]} to ${LEVEL_WORDS[newer.level]}`);
  if ((older.obel ?? 0) !== (newer.obel ?? 0)) out.push(`Lameness grade: ${older.obel ? `Obel ${older.obel}` : "none"} to ${newer.obel ? `Obel ${newer.obel}` : "none"}`);
  return out;
}


export type Item = { id: string; label: string; hint?: string; points: number };

/** Signs of foot pain now. Any one of these means call the vet today. */
export const SIGNS: Item[] = [
  { id: "stance", label: "Stands rocked back, taking weight off the front feet", hint: "Often with the front feet stretched out in front.", points: 5 },
  { id: "reluctant", label: "Does not want to walk, turn or pick up a foot", points: 5 },
  { id: "pulse", label: "Strong, pounding pulse at the back of the fetlock", hint: "You can feel it with two fingers on the inside of the ankle.", points: 5 },
  { id: "heat", label: "Hooves feel hot", points: 4 },
  { id: "short", label: "Short, stilted steps, worse on hard ground or when turning", points: 4 },
  { id: "lying", label: "Lying down much more than usual", points: 3 },
  { id: "rings", label: "New rings or a dished look to the hoof wall", points: 2 },
  { id: "whiteline", label: "Widened white line or a stretched-looking hoof wall", points: 2 },
];

/** Things that raise the odds. They do not mean the horse has it. */
export const RISKS: Item[] = [
  { id: "past", label: "Has had laminitis before", points: 3 },
  { id: "ppid", label: "Has Cushing's disease (PPID) or is an older horse with a long, curly coat or a hard time shedding", points: 3 },
  { id: "ems", label: "Has equine metabolic syndrome or insulin resistance", points: 3 },
  { id: "cresty", label: "Cresty neck or fat pads (over the tail head, behind the shoulder)", points: 2 },
  { id: "heavy", label: "Overweight (body score 7 or more of 9)", points: 2 },
  { id: "grass", label: "On rich or lush grass now, or just moved to it (spring, fall after frost)", points: 2 },
  { id: "grain", label: "Got into grain or feed, or ate far more than usual", points: 3 },
  { id: "breed", label: "Pony, miniature, Morgan, Arabian, Paso Fino or another easy keeper", points: 1 },
  { id: "illness", label: "Recent colic, fever, retained placenta, or a bad infection", points: 2 },
  { id: "steroid", label: "Recent steroid shot or medicine", points: 1 },
  { id: "weight", label: "Hard ground, or standing on one leg because the other is hurt", points: 1 },
];

export type Level = "none" | "low" | "watch" | "high" | "now";
export type Result = { level: Level; score: number; signScore: number; riskScore: number; title: string; do: string[]; why: string; /** Ticked risks to name on the screen, when they are all there is. */ named?: string[] };

export const DISCLAIMER = "This checklist is not a diagnosis. Only a vet can tell if a horse has laminitis. If you are worried, call your vet.";

const sum = (items: Item[], ids: Iterable<string>) => { const on = new Set(ids); return items.reduce((n, i) => n + (on.has(i.id) ? i.points : 0), 0); };

/** Nothing ticked is not a result: an untouched list must never read as good news about a sore horse. */
const nothingTicked = (points: number, obel: number) => points === 0 && obel < 1;

/** Score the ticked boxes. Pain signs weigh the most; any strong sign (or two small ones) sends you to the vet today. */
export function laminitisCheck(signs: Iterable<string>, risks: Iterable<string>, obel = 0): Result {
  const signIds = new Set(signs), riskIds = new Set(risks);
  const signScore = sum(SIGNS, signIds), riskScore = sum(RISKS, riskIds);
  const score = signScore * 2 + riskScore;
  if (nothingTicked(score, obel)) {
    return { level: "none", score, signScore, riskScore, title: "Tick what you see to get a result",
      why: "Nothing is ticked yet, so this page can't say anything about your horse.",
      do: ["Look at how your horse stands, walks and turns, then tick any signs.", "Tick the risk factors that apply to your horse.",
        "If your horse is sore, stands oddly or won't move, call your vet now. Don't wait for this list."] };
  }
  const strong = SIGNS.some((s) => s.points >= 4 && signIds.has(s.id));
  if (strong || signScore >= 6 || obel >= 3) {
    return { level: "now", score, signScore, riskScore, title: "Call your vet now",
      why: "These signs can mean the hoof is hurting inside. Laminitis can get worse in hours.",
      do: ["Call your vet now and say you are worried about laminitis.", "Move your horse as little as you can. Do not force it to walk.",
        "Stand it on soft ground, such as deep sand or shavings, if it can be done without making it walk far.", "Take away all grain, rich hay and grass until your vet says otherwise.",
        "Do not give medicine unless your vet tells you to."] };
  }
  // A horse that got into grain can founder hours later, so this one never waits for a sign.
  if (riskIds.has("grain")) {
    return { level: "now", score, signScore, riskScore, title: "Call your vet now",
      why: "Too much grain or feed can bring on laminitis before you see any signs. Don't wait for sore feet.",
      do: ["Take your horse away from the feed, then call your vet, even if your horse looks fine.", "Tell your vet what it ate, how much and when.",
        "Give no more grain or feed until your vet says so.", "Watch for a pounding pulse at the ankle, hot hooves, sore feet or signs of colic.", "Do not give medicine unless your vet tells you to."] };
  }
  if (signScore >= 2 || (signScore > 0 && riskScore >= 4) || riskScore >= 8 || obel >= 1) {
    return { level: "high", score, signScore, riskScore, title: "Call your vet today",
      why: "One sign or a stack of risk factors is enough to have it looked at before it turns into foot pain.",
      do: ["Call your vet today and tell them what you ticked.", "Keep your horse off lush grass and away from grain.", "Check the digital pulse and hoof warmth twice a day and write it down.",
        "Ask about blood tests for insulin and Cushing's disease if they have not been done."] };
  }
  if (riskScore >= 4) {
    return { level: "watch", score, signScore, riskScore, title: "Higher risk: take steps now",
      why: "No signs of pain, but several things raise the odds. This is the time to act, before there is a problem.",
      do: ["Ask your vet about testing for insulin resistance and Cushing's disease.", "Limit lush grass: a grazing muzzle, a dry lot, or shorter turnout.",
        "Work toward a body score of 5 of 9 with the feed and exercise your vet suggests.", "Check feet and pulse a few times a week."] };
  }
  return { level: "low", score, signScore, riskScore, title: "No signs ticked",
    named: RISKS.filter((x) => riskIds.has(x.id)).map((x) => x.label),
    why: "What you ticked raises the odds of laminitis, even with no signs today. Signs can show up fast.",
    do: ["Keep checking feet and the pulse at the ankle now and then.", "Call your vet if your horse is suddenly sore, stands oddly, or won't move.", "Re-do this checklist when the grass changes or feed changes."] };
}
