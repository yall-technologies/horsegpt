import { taken } from "../../../../../../core/ai/guided/index.ts";
import { matchHorse } from "../../../agent-policy.ts";
import type { Draft } from "../draft.ts";
import { coatOf, exact, oneOf, textField } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { NO_PAPERS } from "./no-papers.ts";
import { BREEDS, COAT, COLORS, SEXES } from "./horse-words.ts";

const NAME_MOST = 120, BARN_MOST = 60, OLDEST = 1950;
const NAME = "\\p{Lu}[\\p{L}\\p{N}']*(?: (?:\\p{Lu}[\\p{L}\\p{N}']*|of|the|N))*";
const QUOTED = `["“]?(${NAME})["”]?`;
const NAMED = [
  new RegExp(`[Rr]egistered(?: name)?(?: is)?:? ${QUOTED}`, "u"),
  new RegExp(`(?:[Nn]amed|(?<![Ww]e )[Cc]alled|[Nn]ame is|[Nn]ame:) ${QUOTED}`, "u"),
  new RegExp(`(?:[Hh]orse|[Mm]are|[Gg]elding|[Ss]tallion|[Ff]illy|[Cc]olt)[,:]? ${QUOTED}`, "u"),
  new RegExp(`[Aa]dd ${QUOTED} to my horses`, "u"),
];
const BARN = new RegExp(`(?:[Bb]arn name(?: is)?:?|[Gg]oes by|(?:[Ww]e )?[Cc]all (?:him|her|it)|[Nn]ickname(?: is)?:?) ${QUOTED}`, "u");
const SIRE = new RegExp(`(?:[Ss]ired by|[Ss]ire(?: is)?:?|\\b[Bb]y) ${QUOTED}`, "u");
const DAM = new RegExp(`(?:[Oo]ut of|[Dd]am(?: is)?:?) ${QUOTED}`, "u");
const YEAR = /\b(?:foaled|born)(?: in)? (\d{4})\b|\b((?:19|20)\d\d)(?= (?:model|foal|mare|gelding|stallion|filly|colt|bay|sorrel|chestnut|black|gr[ae]y|palomino|buckskin|dun|quarter|paint))/;

/** A capitalized name from one of the frames, claimed with the words around it. */
function framed(draft: Draft, pattern: RegExp): string | undefined {
  const match = new RegExp(pattern.source, "du").exec(draft.message);
  const at = match?.indices?.[1];
  if (!match || !at || taken({ from: at[0], to: at[1] }, draft.used)) return undefined;
  draft.take({ from: match.index, to: match.index + match[0].length });
  return match[1];
}

function yearIn(draft: Draft): number | undefined {
  const reply = draft.reply("foal");
  const hit = draft.claim(YEAR);
  const age = draft.claim(/\b\d+[- ]?(?:years?|yrs?|yo)\b(?:[- ]old)?/);
  const said = reply?.low.match(/^\D*((?:19|20)\d\d)\D*$/)?.[1] ?? (hit && (hit.part(1) ?? hit.part(2))!.low);
  if (!said) return age ? draft.ask("foal", "What year was the horse foaled?") : undefined;
  if (hit) exact(draft, hit, "foal");
  const year = Number(said);
  return year >= OLDEST && year <= Number(draft.today.split("-")[0]) ? year : draft.ask("foal", "What year was the horse foaled?");
}

function fill(draft: Draft): Args {
  // "goes by" must be read before "by" is taken for the sire.
  const barn_name = framed(draft, BARN), sire = framed(draft, SIRE), dam = framed(draft, DAM);
  let found: string | undefined;
  for (const pattern of NAMED) found ??= framed(draft, pattern);
  // The only name given is the barn name: that is what the horse is called here.
  found ??= barn_name;
  const isWord = found !== undefined && [...BREEDS, ...COLORS, ...SEXES].some((w) => w.pattern.test(found!.toLowerCase()));
  const name = textField(draft, "name", isWord ? null : found ?? null, "What is the horse's name?", NAME_MOST);
  if (barn_name && barn_name.length > BARN_MOST) draft.ask("extra", "That barn name is too long.");
  const rows = draft.horses.map((h) => ({ id: h.id, name: h.name, barnName: h.barnName }));
  if (matchHorse(rows, name)) draft.ask("name", `You already have a horse that matches "${name}". What is the new horse's name?`);
  draft.claimAll(/\b(?:a |another )?new one\b/);
  draft.claimAll(/\b(?:today|yesterday|last night|this (?:morning|week))\b/);
  const foal_year = yearIn(draft);
  const breed = oneOf(draft, BREEDS, "breed", "Which breed is it?");
  const color = coatOf(draft, COLORS, COAT, "Which color is it?");
  const sex = oneOf(draft, SEXES, "sex", "Is it a mare, gelding, stallion, filly or colt?");
  draft.claimAll(NO_PAPERS);
  draft.claimAll(/\b(?:add|new|horse|horses|foal|another|bought|picked up|brought home|us)\b/);
  return { name, barn_name, breed, sex, color, foal_year, sire, dam };
}

export const addHorse: Spec = {
  key: "add_horse",
  asks: "Add a new horse to my horses",
  words: ["add horse", "new horse", "add a mare", "add a gelding"],
  gate: (low) => /\badd\b(?: (?:a|an|my|another))?(?: new)? (?:[a-z0-9]+ ){0,3}?(?:horse|mare|gelding|stallion|filly|colt)\b|\bnew horse\b|\b(?:got|bought|picked up|brought home) (?:us |me |ourselves |myself )?(?:a|another) new (?:one|horse|mare|gelding|stallion|filly|colt|stud)\b|\badd .{1,60} to my horses\b/.test(low)
    && !/\b(?:stock|tag|story|card|remind|reminder|calendar|expense|goal|ad|listing|shots?|record|ride)\b/.test(low),
  fill,
};
