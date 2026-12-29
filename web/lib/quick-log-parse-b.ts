import { addDays, addMonths, repeatRule } from "./care-dates.ts";
import { need } from "../src/core/data/need.ts";
import { groupIn, groupNoun, groupWords } from "./horse-groups.ts";
import { EXAMPLES, type FeedLine, type QClient, type QContext, type QuickResult, fail } from "./quick-log-types.ts";
import { NUM, STOP, WORD_NUM, cap, findDate, findHorses, findMoney, hDisplay, isFail, nearly, norm, numOf, pad2, pickHorses } from "./quick-log-find.ts";

// ---------------------------------------------------------------- feed
export const TIME_WORDS: [RegExp, FeedLine["time"]][] = [
  [/\b(?:morning|a\.?m\.?|breakfast|sunrise|first thing)\b/i, "morning"], [/\b(?:noon|midday|lunch|afternoon)\b/i, "noon"],
  [/\b(?:evening|p\.?m\.?|dinner|supper|dusk)\b/i, "evening"], [/\b(?:night|bedtime|bed time|late)\b/i, "night"],
];
export const UNIT_RE = "(lbs?|pounds?|kgs?|kilos?|scoops?|qts?|quarts?|flakes?|cups?|oz|ounces?|cans?|tbsp|tablespoons?|tsp|teaspoons?|biscuits?|pumps?)";
export const UNIT_NAME: Record<string, string> = { lb: "lb", lbs: "lb", pound: "lb", pounds: "lb", kg: "kg", kgs: "kg", kilo: "kg", kilos: "kg", scoop: "scoop", scoops: "scoop", qt: "qt", qts: "qt", quart: "qt", quarts: "qt", flake: "flake", flakes: "flake", cup: "cup", cups: "cup", oz: "oz", ounce: "oz", ounces: "oz", can: "can", cans: "can", tbsp: "tbsp", tablespoon: "tbsp", tablespoons: "tbsp", tsp: "tsp", teaspoon: "tsp", teaspoons: "tsp", biscuit: "biscuit", biscuits: "biscuit", pump: "pump", pumps: "pump" };
export const SUPP = /\b(smartpak|supplements?|vitamins?|electrolytes?|probiotics?|biotin|vitamin e|magnesium|omega|flax|joint|gastro|ulcer|calming|salt|ration balancer|mineral)\b/i;
export const HAY = /\b(hay|flakes?|alfalfa|timothy|grass hay|orchard|coastal|bermuda|cubes)\b/i;

export const FEED_TIMES: FeedLine["time"][] = ["morning", "noon", "evening", "night"];
export function timesIn(s: string): FeedLine["time"][] {
  const out: FeedLine["time"][] = [];
  for (const [re, t] of TIME_WORDS) if (re.test(s) && !out.includes(t)) out.push(t);
  if (/\b(twice a day|2x a day|2x|two times a day|bid|twice daily|2 times a day)\b/i.test(s)) for (const t of ["morning", "evening"] as const) if (!out.includes(t)) out.push(t);
  if (/\b(three times a day|3x a day|3x|tid|three times daily)\b/i.test(s)) for (const t of ["morning", "noon", "evening"] as const) if (!out.includes(t)) out.push(t);
  return FEED_TIMES.filter((t) => out.includes(t));
}
export function parseFeed(text: string, ctx: QContext): QuickResult {
  const h = pickHorses(text, ctx, { many: false, need: true });
  if (isFail(h)) return h;
  const horse = need(h.horses[0], "h.horses[0]");
  // Cut the horse's name and a leading "feeding" off, then split into parts.
  let body = " " + text.replace(/['’]s\b/gi, "") + " ";
  for (const w of [horse.name, hDisplay(horse)]) body = body.replace(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "ig"), " ");
  // a misspelled name: drop the first word that fuzzy-matches
  body = body.split(/\s+/).filter((w) => !(w && nearly(norm(w), (norm(hDisplay(horse)).split(" ")[0] ?? "")))).join(" ");
  body = body.replace(/^\s*(?:feeding|feed|diet|gets?|eats?|ration|fed)\s*[:\-]?\s*/i, " ").replace(/^[\s:,\-]+/, "");
  const wholeTimes = timesIn(body.replace(/,/g, " ")).length && /\b(twice a day|2x a day|two times a day|bid|three times a day|3x a day)\b/i.test(body) ? timesIn(body) : [];
  const split = /\bsplit\b/i.test(body);
  const parts = body.split(/\s*(?:,|;|\+|\band\b(?=\s+\d|\s+(?:smartpak|a |some ))|\n)\s*/i).map((s) => s.trim()).filter(Boolean);
  const raw: { time: FeedLine["time"][]; line: Omit<FeedLine, "time"> }[] = [];
  for (const part of parts) {
    let p = " " + part + " ";
    const times = timesIn(p);
    p = p.replace(/\b(?:at|in the|every|each|for)\s+(?:morning|noon|midday|evening|night|bedtime|dinner|breakfast|supper|lunch|afternoon)\b/ig, " ").replace(/\b(?:twice a day|2x a day|2x|two times a day|three times a day|3x a day|bid|split|morning|noon|evening|night|bedtime|breakfast|dinner|supper|a\.?m\.?|p\.?m\.?)\b/ig, " ");
    const am = new RegExp(`\\b(\\d+(?:\\.\\d+)?|\\d+\\s*\\/\\s*\\d+|a|one|two|three|four|half|1/2)\\s*${UNIT_RE}\\b(?:\\s+of)?`, "i").exec(p);
    let amount: number | null = null, unit: string | null = null;
    if (am) {
      const a = (am[1] ?? "").toLowerCase();
      amount = a === "half" ? 0.5 : a.includes("/") ? Number(a.split("/")[0]) / Number(a.split("/")[1]) : WORD_NUM[a] ?? Number(a);
      unit = UNIT_NAME[(am[2] ?? "").toLowerCase()] ?? (am[2] ?? "").toLowerCase();
      p = p.replace(am[0], " ");
    }
    const soaked = /\b(soaked|wet|mash)\b/i.test(p);
    p = p.replace(/\b(soaked|wet|mash|of|some|a little|the|with|plus|then|and|gets|get|eats|feed|fed)\b/ig, " ").replace(/[^\w/&' -]+/g, " ").replace(/\s+/g, " ").trim();
    if (!p && amount == null) { if (soaked && raw.length) need(raw[raw.length - 1], "raw[raw.length - 1]").line.soaked = true; continue; }
    let kind: FeedLine["kind"] = SUPP.test(part) ? "supplement" : HAY.test(part) ? "hay" : "grain";
    if (unit === "flake" || unit === "flake") kind = "hay";
    let product = p;
    if (kind === "hay") product = p ? (/hay/i.test(p) ? p : `${p} hay`) : "Hay";
    if (!product) product = kind === "hay" ? "Hay" : "Feed";
    product = product.split(" ").map((w, i) => (i === 0 || /^[a-z]/.test(w) ? cap(w) : w)).join(" ").replace(/\bHay\b/g, (m, off, s) => (off === 0 ? m : "hay"));
    raw.push({ time: times, line: { kind, product: product.slice(0, 120), amount: amount != null && split && times.length === 0 ? amount : amount, unit, soaked } });
  }
  if (!raw.length) return fail("unclear", "I didn't find what to feed. Try like this:", { examples: [(EXAMPLES[4] ?? "")] });
  const notes: string[] = h.note ? [h.note] : [];
  const lines: FeedLine[] = [];
  let defaulted = false;
  for (const r of raw) {
    let times = r.time;
    if (!times.length) times = wholeTimes.length ? wholeTimes : (defaulted = true, ["morning", "evening"]);
    // "split twice a day": one amount for the day, halved for each feeding
    let amount = r.line.amount;
    if (split && times.length > 1 && amount != null) amount = Math.round((amount / times.length) * 100) / 100;
    for (const t of times) lines.push({ time: t, ...r.line, amount });
  }
  if (defaulted) notes.push('No time said for some of it, so I put it in the morning and evening. Say "at night" or "at noon" to change that.');
  if (raw.some((r) => r.time.length > 1 || wholeTimes.length) && !split) notes.push("Each amount is per feeding. Say \"split\" to divide it between the feedings.");
  lines.sort((a, b) => FEED_TIMES.indexOf(a.time) - FEED_TIMES.indexOf(b.time));
  return { ok: true, draft: { type: "feed", horseId: horse.id, horseName: hDisplay(horse), lines }, notes };
}

// ---------------------------------------------------------------- reminders
export const REM_AREAS: [RegExp, string][] = [
  [/\b(farrier|trim|shoes?|shod|hoof)\b/i, "farrier"], [/\b(dental|teeth|float)\b/i, "dental"], [/\b(vaccin\w*|shots?|deworm\w*|coggins|flu|rhino|worm\w*)\b/i, "vaccines"],
  [/\b(broodmares?|breeding|bred|foaling|foals?|in heat|ultrasound)\b/i, "breeding"], [/\b(vet|doctor|dr\.?|medic\w*|wormer)\b/i, "health"], [/\b(feed|hay|grain|supplement)\b/i, "feed"],
];
export function parseReminder(text: string, ctx: QContext): QuickResult {
  // Group words first: "all the horses" is not a one-horse problem, and "mares" must not be read as a horse called Mary.
  const said = groupWords(text);
  const forGroup = said.keys.length > 0 && !findHorses(said.rest, ctx.horses).found.length;
  const h = forGroup ? { horses: [], note: undefined } : pickHorses(said.rest, ctx, { many: false, need: false });
  if (isFail(h)) return h;
  const horse = h.horses[0] ?? null;
  const group = forGroup ? groupIn(text, ctx.groups ?? [], ctx.horses.map((x) => x.id)) : null;
  let t = " " + text + " ";
  const notes: string[] = [];
  if (forGroup && !group) notes.push(`You have no ${groupNoun(need(said.keys[0], "said.keys[0]"))} on your list yet, so this isn't tied to a horse.`);
  // repeat: "every 8 weeks", "every month", "every other week", "weekly", "monthly"
  let repeat: string | null = null;
  let rm: RegExpExecArray | null;
  if ((rm = new RegExp(`\\bevery\\s+(?:${NUM}\\s+)?(?:other\\s+)?(day|week|month|year)s?\\b`, "i").exec(t))) {
    const other = /other/i.test(rm[0]);
    const n = other ? 2 : rm[1] ? numOf(rm[1].toLowerCase()) : 1;
    const freq = ({ day: "DAILY", week: "WEEKLY", month: "MONTHLY", year: "YEARLY" } as const)[(rm[2] ?? "").toLowerCase() as "day"];
    repeat = repeatRule({ freq, interval: Math.max(1, Math.min(520, Math.round(n))) });
    t = t.replace(rm[0], " ");
  } else if ((rm = /\b(daily|weekly|monthly|yearly|annually)\b/i.exec(t))) {
    repeat = repeatRule({ freq: ({ daily: "DAILY", weekly: "WEEKLY", monthly: "MONTHLY", yearly: "YEARLY", annually: "YEARLY" } as const)[(rm[1] ?? "").toLowerCase() as "daily"], interval: 1 });
    t = t.replace(rm[0], " ");
  }
  // time of day
  let time: string | null = null;
  const tm = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)\b|\bat\s+(\d{1,2}):(\d{2})\b/i.exec(t);
  if (tm) {
    let hh = Number(tm[1] ?? tm[4]); const mm = Number(tm[2] ?? tm[5] ?? 0); const ap = (tm[3] ?? "").toLowerCase();
    if (ap.startsWith("p") && hh < 12) hh += 12; if (ap.startsWith("a") && hh === 12) hh = 0;
    if (hh <= 23 && mm <= 59) { time = `${pad2(hh)}:${pad2(mm)}`; t = t.replace(tm[0], " "); }
  }
  const d = findDate(t, ctx.today, "future");
  t = d.rest;
  let date = d.value;
  if (!date) {
    if (repeat) { const r = /FREQ=(\w+);INTERVAL=(\d+)/.exec(repeat)!; const n = Number(r[2]); date = r[1] === "DAILY" ? addDays(ctx.today, n) : r[1] === "WEEKLY" ? addDays(ctx.today, 7 * n) : r[1] === "MONTHLY" ? addMonths(ctx.today, n) : addMonths(ctx.today, 12 * n); notes.push("The first one is one round from today. Say a day to start on a different one."); }
    else { date = ctx.today; notes.push("No day said, so it is today."); }
  }
  // the title: what is left once the words about reminding are cut away
  let title = t.replace(/\b(please\s+)?(remind me|set (?:a )?reminder|reminder)\b/ig, " ").replace(/\b(?:on|to|that|about|for me)\b(?=\s)/ig, (m) => (m.toLowerCase() === "to" ? " " : " "));
  if (horse) title = title.replace(new RegExp(`\\b(?:for\\s+)?${hDisplay(horse).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:'s)?\\b`, "ig"), " ");
  else title = title.replace(/\bfor\b\s*$/i, " ");
  title = title.replace(/\bfor\s*$/i, "").replace(/[^\w'&/$ -]+/g, " ").replace(/\s+/g, " ").trim();
  // a misspelled name left in the title
  if (horse) title = title.split(" ").filter((w) => !nearly(norm(w), (norm(hDisplay(horse)).split(" ")[0] ?? ""))).join(" ").replace(/\bfor\s*$/i, "").trim();
  title = cap(title);
  if (!title) return fail("unclear", "What should I remind you about? Try like this:", { examples: [(EXAMPLES[5] ?? ""), (EXAMPLES[6] ?? "")] });
  const area = REM_AREAS.find(([re]) => re.test(text))?.[1] ?? "barn";
  const full = horse && !new RegExp(`\\b${norm(hDisplay(horse))}\\b`, "i").test(norm(title)) ? `${title}: ${hDisplay(horse)}` : title;
  const rw = repeat ? (() => { const r = /FREQ=(\w+);INTERVAL=(\d+)/.exec(repeat)!; const n = Number(r[2]); const u = ({ DAILY: "day", WEEKLY: "week", MONTHLY: "month", YEARLY: "year" } as Record<string, string>)[(r[1] ?? "")]; return n === 1 ? `Every ${u}` : `Every ${n} ${u}s`; })() : null;
  return { ok: true, draft: { type: "reminder", title: full.slice(0, 200), date, time, repeat, repeatWords: rw, horseId: horse?.id ?? null, horseName: horse ? hDisplay(horse) : null, area,
    ...(group ? { horseIds: group.ids, horseNames: ctx.horses.filter((x) => group.ids.includes(x.id)).map(hDisplay), groupLabel: group.label } : {}) }, notes: h.note ? [h.note, ...notes] : notes };
}

// ---------------------------------------------------------------- money
export const EXP_KINDS: [RegExp, string, string][] = [
  [/\b(vet|veterinar\w*|exam|x-?ray|surgery|medicine|meds)\b/i, "vet", "Vet"], [/\b(farrier|trim|shoes?|shoeing|hoof)\b/i, "farrier", "Farrier"], [/\b(dental|teeth|float)\b/i, "dental", "Dental"],
  [/\b(hay|grain|feed|senior|pellets?|alfalfa)\b/i, "feed", "Feed"], [/\b(supplements?|smartpak|vitamins?)\b/i, "supplements", "Supplements"], [/\b(bedding|shavings|pine|straw)\b/i, "bedding", "Bedding"],
  [/\bboard(?:ing)?\b/i, "board", "Board"], [/\b(training|trainer|lessons?|coach\w*)\b/i, "training", "Training"], [/\b(entry|entries|entry fees?|nominations?)\b/i, "entries", "Entries"],
  [/\b(fuel|gas|diesel)\b/i, "fuel", "Fuel"], [/\b(haul\w*|trailer)\b/i, "hauling", "Hauling"], [/\b(tack|saddle|bridle|blanket|equipment|boots?)\b/i, "equipment", "Equipment"],
  [/\binsurance\b/i, "insurance", "Insurance"], [/\b(breeding|stud fee|semen)\b/i, "breeding", "Breeding"], [/\b(staff|wages|labor|help)\b/i, "staff", "Staff"],
];
export function parseExpense(text: string, ctx: QContext): QuickResult {
  const money = findMoney(text);
  if (money.value == null || money.value <= 0) return fail("bad_number", "How much was it? Put the amount in, like $85.", { examples: [(EXAMPLES[8 - 1] ?? "")] });
  const h = pickHorses(money.rest, ctx, { many: true, need: false });
  if (isFail(h)) return h;
  const d = findDate(money.rest, ctx.today, "past");
  const ek = EXP_KINDS.find(([re]) => re.test(text));
  const kind = ek?.[1] ?? "other", kindLabel = ek?.[2] ?? "Other";
  const vm = /\b(?:from|at|to)\s+([A-Z][\w&'.-]*(?:\s+[A-Z][\w&'.-]*){0,3})/.exec(text);
  const vendor = vm && !h.horses.some((x) => norm(hDisplay(x)) === norm((vm[1] ?? ""))) ? (vm[1] ?? "").trim() : null;
  const n = h.horses.length;
  const horses = h.horses.map((x, i) => ({ id: x.id, name: hDisplay(x), cents: n ? Math.floor(money.value! / n) + (i === 0 ? money.value! - Math.floor(money.value! / n) * n : 0) : 0 }));
  const notes: string[] = h.note ? [h.note] : [];
  if (n > 1) notes.push(`Split evenly between ${n} horses.`);
  if (n === 0) notes.push("No horse named, so this goes on the barn.");
  return { ok: true, draft: { type: "expense", kind, kindLabel, cents: money.value, date: d.value ?? ctx.today, vendor, horses, notes: null }, notes };
}

export function parseInvoice(text: string, ctx: QContext): QuickResult {
  const money = findMoney(text);
  if (money.value == null || money.value <= 0) return fail("bad_number", "How much should the bill be? Put the amount in, like $450.", { examples: [(EXAMPLES[8] ?? "")] });
  const clients = ctx.clients ?? [];
  const m = /\b(?:bill|invoice|charge)\s+(?:the\s+)?([A-Za-z][\w'.-]*(?:\s+[A-Za-z][\w'.-]*)?)/i.exec(money.rest);
  const heard = m ? (m[1] ?? "").trim() : "";
  const words = norm(heard).split(" ").filter(Boolean);
  // the client is the longest run of the words after "bill" that fits a client's name
  let found: QClient | null = null;
  for (const c of clients) {
    const cn = norm(c.name).split(" ");
    if (words.some((w) => cn.some((p) => w === p || nearly(w, p)))) { found = c; break; }
  }
  const firstWord = words[0] ?? "";
  const who = heard ? heard.split(" ")[0] : "";
  if (!found) {
    const name = who && !STOP.has(firstWord) ? cap(who.replace(/[.,]$/, "")) : "that person";
    return fail("no_client", `I can't bill ${name}: they aren't a client on your barn team yet. Add them as a client first, then say it again.`, { fixHref: "/barn/team", fixLabel: "Add a client" });
  }
  const desc = money.rest.replace(m![0], " ").replace(/\b(?:for|to|of)\b/i, " ").replace(/\s+/g, " ").replace(/^[\s:,-]+|[\s:,-]+$/g, "").trim();
  const d = findDate(desc, ctx.today, "past");
  const description = cap((d.value ? d.rest : desc).replace(/\s+/g, " ").trim()) || "Services";
  return { ok: true, draft: { type: "invoice", clientId: found.id, clientName: found.name, cents: money.value, description: description.slice(0, 200), date: d.value ?? ctx.today }, notes: ["This makes a draft bill. Nothing goes to the client until you send it from Billing."] };
}

// ---------------------------------------------------------------- share
export function parseShare(text: string, ctx: QContext): QuickResult {
  const h = pickHorses(text, ctx, { many: false, need: true });
  if (isFail(h)) return h;
  const horse = need(h.horses[0], "h.horses[0]");
  const notes: string[] = h.note ? [h.note] : [];
  let days: 1 | 7 | 30 = 7;
  const dm = new RegExp(`\\bfor\\s+${NUM}\\s*(hour|day|week|month)s?\\b|\\b${NUM}\\s*-?\\s*(hour|day|week|month)s?\\b`, "i").exec(text);
  if (/\b(a week|one week|1 week|week)\b/i.test(text) && !dm) days = 7;
  if (dm) {
    const n = numOf((dm[1] ?? dm[3] ?? "").toLowerCase()); const u = (dm[2] ?? dm[4] ?? "").toLowerCase();
    const want = u === "hour" ? 1 : u === "day" ? n : u === "week" ? n * 7 : n * 30;
    days = want <= 1 ? 1 : want <= 7 ? 7 : 30;
    if (![1, 7, 30].includes(want)) notes.push(`Links last 1, 7 or 30 days. I picked ${days} days${want > 30 ? ", the longest" : ""}.`);
    if (want > 30) notes.push("30 days is the longest a link can last.");
  } else if (/\btomorrow|overnight|24 hours\b/i.test(text)) days = 1;
  const rm = /\bwith\s+((?:dr\.?\s+)?[A-Za-z][\w'.-]*(?:\s+[A-Za-z][\w'.-]*)?)/i.exec(text);
  const recipient = rm ? (rm[1] ?? "").replace(/\s+(for|until|to)\b.*$/i, "").trim() : null;
  const preset = /\b(sale|sell|selling|buyer|pre-?purchase)\b/i.test(text) ? "sale" : /\b(everything|all records|all of it|full)\b/i.test(text) ? "all" : "vet";
  const presetWords = preset === "vet" ? "Last 12 months of visits and shots, medicines, usual vitals, allergies and notes. No money." : preset === "sale" ? "Shots, deworming, papers, health and vet history, farrier, dental and vitals. No money." : "Every section, including expenses.";
  notes.push("This makes a link anyone who has it can open until it runs out. You can take it back any time.");
  return { ok: true, draft: { type: "share", horseId: horse.id, horseName: hDisplay(horse), days, preset, presetWords, recipient }, notes };
}

