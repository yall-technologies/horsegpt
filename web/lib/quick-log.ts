// Quick log: one sentence in, one typed draft out. No AI key and no network: plain rules, unit-tested in tests/unit/quick-log.test.mjs.
// "Dobe 99.8, pulse 38" is a vitals reading. "Dobe got Flu/Rhino today, due in 6 months" is a care record. "Dobe: 6 lb Senior, 2 flakes" is a
// feed plan. "remind me Friday to call the farrier" is a reminder. "spent $85 on farrier for Dobe" is an expense. "bill Jo $450 for December
// training" is a draft invoice. "share Dobe's health with Dr. Lee for 7 days" is an expiring link. Anything else comes back as
// "I didn't understand" with examples. The screen shows the draft as one confirm card; nothing is saved until the member taps Save.
// Pure: it never reads the clock or the database. Dates are "YYYY-MM-DD" in the member's own time zone.
import { addDays } from "./care-dates.ts";
import { VITALS } from "./vitals.ts";
import { type Draft, type FeedLine, type QContext, type QuickResult, fail } from "./quick-log-types.ts";
import { MONTH_NAMES, centsWords, clean, plural, ymd } from "./quick-log-find.ts";
import { parseCare, parseRide, parseVitals } from "./quick-log-parse-a.ts";
import { FEED_TIMES, parseExpense, parseFeed, parseInvoice, parseReminder, parseShare } from "./quick-log-parse-b.ts";

export { EXAMPLES } from "./quick-log-types.ts";
export type { QHorse, QClient, QContext, VitalFlag, VitalsDraft, CareDraft, FeedLine, FeedDraft, ReminderDraft, ExpenseDraft, InvoiceDraft, ShareDraft, RideKind, RideDraft, Draft, Fail, QuickResult } from "./quick-log-types.ts";
export { centsWords, findDate, weekdayDate, findNextDue, findMoney, editDistance, nearly, findHorses } from "./quick-log-find.ts";
export type { Found } from "./quick-log-find.ts";
export { findMinutes } from "./quick-log-parse-a.ts";
export { FEED_TIMES } from "./quick-log-parse-b.ts";
// ---------------------------------------------------------------- the front door
export function parseQuickLog(input: string, ctx: QContext): QuickResult {
  const text = clean(String(input ?? "")).slice(0, 600);
  if (!text) return fail("empty", "Type what happened, in your own words.");
  const lower = text.toLowerCase();
  const kind = intentOf(lower);
  if (!kind) return fail("unclear", "I didn't understand that one. Try something like these:");
  switch (kind) {
    case "share": return parseShare(text, ctx);
    case "reminder": return parseReminder(text, ctx);
    case "invoice": return parseInvoice(text, ctx);
    case "expense": return parseExpense(text, ctx);
    case "vitals": return parseVitals(text, ctx);
    case "feed": return parseFeed(text, ctx);
    case "care": return parseCare(text, ctx);
    case "ride": return parseRide(text, ctx);
  }
}

type Intent = "share" | "reminder" | "invoice" | "expense" | "vitals" | "feed" | "care" | "ride";
// Riding words: "rode 20 minutes", "lesson on Dobe", "trail ride Saturday", "lunged Lucy 15 min", "worked barrels".
const RIDE_RE = /\b(rode|ride|rides|riding|ridden|lessons?|trail|loped|loping|lope|trotted|trotting|cantered|cantering|galloped|schooled|schooling|lunged|lunging|longed|longeing|lunge|longe|ponied|hot ?walked|exercised|conditioning|flatwork|worked (?:on |the )?(?:barrels?|poles|cattle|cows|pattern|patterns|flatwork|circles|lead changes|spins|stops)|barrel pattern|pole pattern|reining pattern|warm(?:ed)? up)\b/i;
const STRONG_VITAL_RE = /\b(temp(?:erature)?|pulse|heart rate|resp(?:iration|irations)?|bpm|bcs|body (?:condition )?score|condition score|weigh(?:s|ed|t)?)\b|°/i;
const CARE_RE = /\b(vaccin\w*|shots?|flu|rhino|tetanus|west nile|wnv|rabies|strangles|eewt|booster|dewormed?|deworming|worm(?:ed|er)?|ivermectin|panacur|fenbendazole|moxidectin|pyrantel|strongid|equimax|quest|farrier|trim(?:med)?|shoes?|shod|shoeing|reset|dental|teeth|float(?:ed)?|coggins|vet|vet visit|exam(?:ined)?|checkup|check-up|chiro\w*|massage|acupuncture|injection|injected)\b/i;
const VITAL_RE = /\b(temp(?:erature)?|pulse|heart rate|hr|resp(?:iration|irations)?|rr|breath(?:s|ing)?|bpm|bcs|body (?:condition )?score|condition score|weigh(?:s|ed|t)?|scale)\b|°|\b(?:9\d|10\d)\.\d\b/i;
const FEED_RE = /\b(flakes?|scoops?|quarts?|qt|cups?|grain|senior|pellets?|alfalfa|timothy|beet pulp|oats|bran|smartpak|supplements?|soaked|twice a day|2x a day|bid)\b|\b\d+(?:\.\d+)?\s*(?:lb|lbs|pounds?|kg)\b.*\b(?:morning|night|noon|evening|am|pm)\b/i;

function intentOf(l: string): Intent | null {
  if (/\bshare\b/.test(l) && /\b(health|records?|report|care|vaccines?|history|papers|file|chart)\b/.test(l)) return "share";
  if (/^\s*(please\s+)?remind\b|^\s*reminder\b|\bremind me\b|^\s*every\s+\w+\s+(day|week|month|year)s?\b|^\s*set (a )?reminder\b/.test(l)) return "reminder";
  if (/\b(bill|invoice|charge)\b/.test(l) && (/\$|\bdollars?\b|\bbucks\b/.test(l) || /\d/.test(l))) return "invoice";
  if (/^\s*(i\s+)?(spent|paid|bought|expense|cost me|pay)\b/.test(l) || /\bspent\b|\bpaid\b|\bbought\b/.test(l)) return "expense";
  if (RIDE_RE.test(l) && !STRONG_VITAL_RE.test(l) && !/\b(vaccin\w*|dewormed?|farrier|dental|coggins|shots?)\b/.test(l)) return "ride";
  const hasFeedWord = /\b(flakes?|scoops?|grain|senior|pellets?|alfalfa|timothy|smartpak|supplements?|beet pulp)\b/.test(l);
  if (VITAL_RE.test(l) && !(hasFeedWord && !/\b(temp|pulse|resp|bcs|body score|weigh)/.test(l))) return "vitals";
  if (/\b\d{3,4}\s*(?:lb|lbs|pounds?)\b/.test(l) && !CARE_RE.test(l) && !hasFeedWord) return "vitals";
  if (FEED_RE.test(l) && !/\b(dewormed?|vaccin\w*|farrier|dental)\b/.test(l)) return "feed";
  if (CARE_RE.test(l)) return "care";
  if (/\$|\bdollars?\b/.test(l)) return "expense";
  return null;
}

// ---------------------------------------------------------------- the words the confirm card shows
export type Card = { heading: string; lines: { label: string; value: string }[]; flags: { level: "watch" | "call"; text: string }[]; saveLabel: string };
const tidyDate = (ymd: string, today: string) => {
  if (ymd === today) return "Today";
  if (ymd === addDays(today, -1)) return "Yesterday";
  if (ymd === addDays(today, 1)) return "Tomorrow";
  const [y = 0, m = 0, d = 0] = ymd.split("-").map(Number);
  return `${MONTH_NAMES[m - 1] ?? ""} ${d}${y !== Number(today.slice(0, 4)) ? `, ${y}` : ""}`;
};
const joinNames = (n: string[]) => (n.length <= 2 ? n.join(" and ") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`);
const NAMES_SHOWN = 6;
/** How many horses and which, so the member sees what will be saved. */
const someNames = (n: string[]) => `${n.length}: ${n.slice(0, NAMES_SHOWN).join(", ")}${n.length > NAMES_SHOWN ? ` and ${n.length - NAMES_SHOWN} more` : ""}`;
const TIME_LABEL: Record<FeedLine["time"], string> = { morning: "Morning", noon: "Noon", evening: "Evening", night: "Night" };

export function cardFor(d: Draft, today: string): Card {
  switch (d.type) {
    case "vitals": {
      const v = d.details; const rows: { label: string; value: string }[] = [];
      if (v.temp_f != null) rows.push({ label: "Temperature", value: `${v.temp_f} °F` });
      if (v.pulse != null) rows.push({ label: "Pulse", value: `${v.pulse} a minute` });
      if (v.resp != null) rows.push({ label: "Breathing", value: `${v.resp} a minute` });
      if (v.weight_lb != null) rows.push({ label: "Weight", value: `${v.weight_lb} lb` });
      if (v.bcs != null) rows.push({ label: "Body score", value: `${v.bcs} of 9` });
      return { heading: "Vitals", lines: [{ label: "Horse", value: d.horseName }, { label: "Day", value: tidyDate(d.date, today) }, ...rows],
        flags: d.flags.map((f) => ({ level: f.status === "urgent" ? "call" as const : "watch" as const, text: `${f.label} ${f.value}: ${f.words}` })), saveLabel: "Save vitals" };
    }
    case "care": {
      const lines = [{ label: d.horseNames.length > 1 ? "Horses" : "Horse", value: joinNames(d.horseNames) }, { label: "What", value: d.title }, { label: "Day", value: tidyDate(d.date, today) }];
      lines.push({ label: "Next due", value: d.nextDueOn ? `${tidyDate(d.nextDueOn, today)}${d.nextSource === "default" ? " (the usual)" : ""}` : "None" });
      if (d.centsEach != null) lines.push({ label: "Cost", value: d.horseIds.length > 1 ? `${centsWords(d.centsEach)} each (${centsWords(d.centsTotal ?? d.centsEach * d.horseIds.length)} total)` : centsWords(d.centsEach) });
      return { heading: d.kindLabel, lines, flags: [], saveLabel: "Save record" };
    }
    case "feed": {
      const byTime = FEED_TIMES.filter((t) => d.lines.some((l) => l.time === t));
      return { heading: "Feeding", lines: [{ label: "Horse", value: d.horseName }, ...byTime.map((t) => ({ label: TIME_LABEL[t], value: d.lines.filter((l) => l.time === t).map((l) => [l.amount != null ? `${l.amount}${l.unit ? ` ${l.unit}${l.amount !== 1 && !["lb", "kg", "oz", "qt", "tbsp", "tsp"].includes(l.unit) ? "s" : ""}` : ""}` : null, l.soaked ? "soaked" : null, l.product].filter(Boolean).join(" ")).join(", ") }))], flags: [], saveLabel: "Add to feed plan" };
    }
    case "reminder":
      return { heading: "Reminder", lines: [{ label: "What", value: d.title }, ...(d.horseNames ? [{ label: "Horses", value: someNames(d.horseNames) }] : []), { label: "Day", value: `${tidyDate(d.date, today)}${d.time ? ` at ${d.time}` : ""}` }, ...(d.repeatWords ? [{ label: "Repeats", value: d.repeatWords }] : [])], flags: [], saveLabel: "Save reminder" };
    case "expense":
      return { heading: "Expense", lines: [{ label: "What", value: d.kindLabel }, { label: "Amount", value: centsWords(d.cents) }, { label: "Day", value: tidyDate(d.date, today) }, { label: "Horse", value: d.horses.length ? joinNames(d.horses.map((x) => x.name)) : "The barn" }, ...(d.vendor ? [{ label: "Paid to", value: d.vendor }] : [])], flags: [], saveLabel: "Save expense" };
    case "invoice":
      return { heading: "Draft bill", lines: [{ label: "Client", value: d.clientName }, { label: "Amount", value: centsWords(d.cents) }, { label: "For", value: d.description }], flags: [], saveLabel: "Make draft bill" };
    case "ride": {
      const hm = d.minutes == null ? null : d.minutes >= 60 ? `${Math.floor(d.minutes / 60)} hr${d.minutes % 60 ? ` ${d.minutes % 60} min` : ""}` : `${d.minutes} min`;
      const HOW = ["", "Rough", "Not great", "OK", "Good", "Great"];
      return { heading: d.kindLabel, lines: [{ label: "Horse", value: d.horseName ?? "No horse (your own log)" }, { label: "Day", value: tidyDate(d.date, today) },
        ...(hm ? [{ label: "How long", value: hm }] : []), ...(d.what ? [{ label: "Worked on", value: d.what }] : []), ...(d.howItWent ? [{ label: "How it went", value: HOW[d.howItWent] ?? "" }] : [])],
        flags: [], saveLabel: "Save to ride log" };
    }
    case "share":
      return { heading: "Share link", lines: [{ label: "Horse", value: d.horseName }, { label: "What", value: d.presetWords }, { label: "Works for", value: plural(d.days, "day") }, ...(d.recipient ? [{ label: "For", value: d.recipient }] : [])], flags: [], saveLabel: "Make link" };
  }
}
void VITALS;
