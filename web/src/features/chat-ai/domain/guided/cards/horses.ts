// Cards about the horses themselves: how many and which, and one horse's details. What is not on file is said plainly.
import { plainWords } from "../../../../../core/ai/plain-words.ts";
import type { Card, Horse } from "../records.ts";
import { joined, plural, unread } from "./format.ts";
import { about, horseHref, label, who, type Ctx } from "./scope.ts";
import { grouped } from "./group.ts";

const SEXES: [RegExp, string, string][] = [
  [/\bmares?\b/i, "mare", "mares"], [/\bgeldings?\b/i, "gelding", "geldings"], [/\bstallions?\b|\bstuds?\b/i, "stallion", "stallions"],
  [/\bcolts?\b/i, "colt", "colts"], [/\bfill(?:y|ies)\b/i, "filly", "fillies"],
];
const MOST_HORSES = 20, YEAR_CHARS = 4;

export const breedsIn = (message: string, horses: readonly Horse[]) => {
  const said = plainWords(message);
  return [...new Set(horses.flatMap((h) => (h.breed?.trim() && (said.includes(plainWords(h.breed)) || said.includes(plainWords(`${h.breed}s`))) ? [h.breed.trim()] : [])))];
};

export function myHorseCards(ctx: Ctx): Card[] {
  const { horses } = ctx.records;
  if (ctx.named || ctx.asked.period) return [];
  const card = (id: string, words: string[], asks: string, text: string): Card => ({
    id: `horses-${id}`, words: ["horses", "how many", ...words], asks, about: "all horses", href: "/horses/manage",
    text: horses.cut ? "Your horse list is too long for me to count here. The horses page shows it." : text,
  });
  const names = (rows: Horse[]) => joined(rows.map((h) => label(ctx, h)));
  const sex = SEXES.find(([re]) => re.test(ctx.message)), breeds = breedsIn(ctx.message, horses.rows);
  if (breeds.length || sex) {
    const [, key, plain] = sex ?? [null, null, "horses"];
    const rows = horses.rows.filter((h) => (!key || h.sex?.toLowerCase() === key) && (!breeds.length || breeds.includes(h.breed?.trim() ?? "")));
    const unknown = horses.rows.filter((h) => (key && (!h.sex || h.sex === "unknown")) || (breeds.length > 0 && !h.breed)).length;
    const kind = `${breeds.join(" or ")}${breeds.length ? " " : ""}${plain}`;
    return [card("some", [plain, ...breeds], `How many ${kind} do I have, and which ones?`,
      `Your horse list shows ${rows.length} ${kind}${rows.length ? `: ${names(rows)}` : ""}.${unknown ? ` ${plural(unknown, "horse")} may be missing from that because it is not on file.` : ""}`)];
  }
  const each = (h: Horse) => {
    const looks = [h.color, h.breed, h.sex === "unknown" ? null : h.sex].filter(Boolean).join(" ");
    const facts = [h.name !== label(ctx, h) ? h.name : "", looks, h.foalYear ? `foaled ${h.foalYear}` : ""].filter(Boolean).join(", ");
    return `${label(ctx, h)}${facts ? ` (${facts})` : ""}`;
  };
  const rows = horses.rows.length > MOST_HORSES ? names(horses.rows) : horses.rows.map(each).join("; ");
  return [card("all", ["which", "list", "names", "count", "my horses"], "How many horses do I have, and what are their names?",
    horses.rows.length ? `Your horse list has ${plural(horses.rows.length, "horse")} (yours and ones you look after): ${rows}.` : "No horses are on your horse list yet.")];
}

type Field = { id: string; asked: RegExp; words: string[]; asks: string; line: (ctx: Ctx, h: Horse) => string | null };

const plain = (id: "breed" | "color" | "sex", words: string[], asked: RegExp): Field => ({
  id, asked, words, asks: `What ${id} is`,
  line: (ctx, h) => (h[id]?.trim() && h[id] !== "unknown" ? `${label(ctx, h)}'s ${id} on file: ${h[id]}.` : `No ${id} is on file for ${label(ctx, h)}.`),
});

const parent = (id: "sire" | "dam", words: string[], asked: RegExp): Field => ({
  id, asked, words, asks: `Who is the ${id} of`,
  line: (ctx, h) => {
    const found = ctx.records.parents?.[h.id];
    if (!found) return null;
    if (found.failed) return unread("horse details");
    return found[id]?.trim() ? `${label(ctx, h)}'s ${id} on file: ${found[id]}.` : `${label(ctx, h)}'s horse details don't list a ${id}. The pedigree on the horse page may show more.`;
  },
});

const FIELDS: Field[] = [
  { id: "age", asked: /\bhow old\b|\bage\b|\bborn\b|\bfoal(?:ed| year)\b/i, words: ["how old", "age", "born", "foaled", "foal year"], asks: "How old is",
    line: (ctx, h) => {
      const years = Number(ctx.today.slice(0, YEAR_CHARS)) - (h.foalYear ?? Number.NaN);
      return years >= 0 ? `${label(ctx, h)} was foaled in ${h.foalYear}, which makes ${label(ctx, h)} ${years} this year.` : `No foal year is on file for ${label(ctx, h)}, so I can't say the age.`;
    } },
  { id: "name", asked: /\bregistered\b|\bregistry\b|\bfull name\b/i, words: ["registered", "registered name", "full name"], asks: "What is the registered name of",
    line: (ctx, h) => `${label(ctx, h)}'s name on the horse list: ${h.name}.` },
  plain("breed", ["breed", "what kind", "breeding"], /\bbreed(?:ing)?\b/i),
  plain("color", ["color", "colour"], /\bcolou?r\b/i),
  plain("sex", ["sex", "mare or gelding", "gelding", "mare", "stallion"], /\bsex\b|\bmare\b|\bgelding\b|\bstallion\b|\bcolt\b|\bfilly\b/i),
  parent("sire", ["sire", "father", "dad", "stud", "out of"], /\bsire\b|\bfather\b|\bdad\b|\bpedigree\b|\bbred\b|\bbreeding\b/i),
  parent("dam", ["dam", "mother", "mom", "out of"], /\bdam\b|\bmother\b|\bmom\b|\bpedigree\b|\bout of\b|\bbreeding\b/i),
];

export function detailCards(ctx: Ctx): Card[] {
  if (!ctx.horses.length || ctx.horses.length > MOST_HORSES) return [];
  const asked = FIELDS.filter((f) => f.asked.test(ctx.message));
  const card = (id: string, words: string[], asks: string, lines: (string | null)[]): Card[] =>
    lines.some((l) => l === null) ? [] : [{ id: `details-${id}`, words, asks, text: lines.join(" "), about: about(ctx), href: horseHref(ctx, "/horses/manage") }];
  const lines = (f: Field) => {
    if (ctx.horses.some((h) => f.line(ctx, h) === null)) return [null];
    return [grouped(ctx, (h) => f.line(ctx, h)!)];
  };
  const one = (f: Field) => card(f.id, f.words, `${f.asks} ${who(ctx)}?`, lines(f));
  // Several things asked at once ("momma and daddy") get one answer with all of them.
  const both = asked.length > 1 ? card("asked", asked.flatMap((f) => f.words), `${asked.map((f) => f.asks.replace(/ of$| is$/, "")).join(" and ")}: ${who(ctx)}?`, asked.flatMap(lines)) : [];
  if (asked.length) return [...both, ...asked.flatMap(one)];
  const all = ctx.horses.flatMap((h) => FIELDS.map((f) => f.line(ctx, h)).filter((l) => l !== null));
  return [...card("all", ["details", "tell me about", "info", "information"], `What details are on file for ${who(ctx)}?`, all), ...FIELDS.flatMap(one)];
}
