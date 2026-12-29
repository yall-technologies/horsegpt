// What is being advertised. Two answers, or none, is a question.
import { HORSE_KINDS, type Kind } from "../../../../../../../lib/market/core.ts";
import type { Draft } from "../draft.ts";
import { everyHorse } from "../horse.ts";

type Word = { value: Kind; pattern: RegExp };
export const THINGS: Word[] = [
  { value: "tack", pattern: /\b(?:tack|saddles?|bridles?|headstalls?|saddle pads?|halters?|reins|breast ?collars?|cinch(?:es)?|chaps|bits?(?! of)|(?:horse |turnout )?blankets?)\b/ },
  { value: "trailer", pattern: /\b(?:horse |stock )?trailers?\b/ },
  { value: "equipment", pattern: /\b(?:equipment|panels?|feeders?|waterers?|stall mats?|round pen|arena (?:drag|groomer)|hay rings?|mounting block)\b/ },
  { value: "property", pattern: /\b(?:horse property|property|acreage|\d+ acres?|ranch(?! (?:saddle|horse|broke|work|gelding|mare|versatility)))\b/ },
];
const DEALS: Word[] = [
  { value: "horse_lease", pattern: /\bleas(?:e|ing)\b/ },
  { value: "horse_share", pattern: /\b(?:horse share|share board|part board|shareboard)\b/ },
  { value: "rehome", pattern: /\b(?:re-?hom(?:e|ing)|adopt(?:ion)?(?! fee)|good home)\b/ },
  { value: "stallion_service", pattern: /\b(?:stud service|stallion service|at stud|stud fee|breedings?)\b/ },
];
const SALE = /\b(?:for sale|sell(?:ing)?)\b/;
// A horse word that only describes a thing ("horse trailer", "mare halter") is not a horse.
const BEAST = /(?<!\b(?:\d|one|two|three|four)[ -])\b(?:horse|mare|gelding|stallion|stud(?! (?:fee|service))|colt|filly|pony)\b(?![ -](?:slant|stock|trailer|blanket|halter|property|saddle|tack|panel|feeder|equipment|share|service))/;
const WHICH = "What are you posting: a horse, tack, a trailer, property or equipment?";
const HOW = "Is this horse ad for sale, lease, a board share, rehoming or stallion service?";

export function kindOf(draft: Draft): Kind {
  const low = draft.low;
  const things = THINGS.filter((w) => w.pattern.test(low)).map((w) => w.value);
  const deals = DEALS.filter((w) => w.pattern.test(low)).map((w) => w.value);
  const named = everyHorse(draft.message, draft.horses).found.some((h) => !/^'s\b/i.test(draft.message.slice(h.to)) && !/'s$/i.test(draft.slice(h)));
  const horse = named || BEAST.test(low) || deals.length > 0;
  const what = draft.reply("kind")?.low, how = draft.reply("deal")?.low;
  if (what) {
    const said = THINGS.filter((w) => w.pattern.test(what)).map((w) => w.value);
    if (said.length === 1 && !BEAST.test(what)) return said[0]!;
    if (said.length || !BEAST.test(what)) draft.ask("kind", WHICH);
  } else {
    if (things.length > 1 || (things.length && horse)) draft.ask("kind", "One ad is for one thing. What should this one be: a horse, tack, a trailer, property or equipment?");
    if (things.length) return things[0]!;
    if (!horse) draft.ask("kind", WHICH);
  }
  if (how) {
    const said = [...DEALS.filter((w) => w.pattern.test(how)).map((w) => w.value), ...(/\b(?:sale|sell)\b/.test(how) ? ["horse_sale" as const] : [])];
    return said.length === 1 && HORSE_KINDS.includes(said[0]!) ? said[0]! : draft.ask("deal", HOW);
  }
  const found = [...deals, ...(SALE.test(low) ? ["horse_sale" as const] : [])];
  return found.length === 1 ? found[0]! : draft.ask("deal", HOW);
}
