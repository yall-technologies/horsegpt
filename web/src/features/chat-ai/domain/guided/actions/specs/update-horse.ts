import { taken } from "../../../../../../core/ai/guided/index.ts";
import type { Draft } from "../draft.ts";
import { horseName } from "../horse.ts";
import { coatOf, oneOf } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { BREEDS, COAT, COLORS, SEXES } from "./horse-words.ts";

const OLDEST = 1950, BARN_MOST = 60, PARENT_MOST = 120;
const LINK = "(?: (?:to|is|as)\\b)?:? ";
const NAME = "[\"“]?(\\p{Lu}[\\p{L}\\p{N}']*(?: (?:\\p{Lu}[\\p{L}\\p{N}']*|of|the|N))*)[\"”]?";
const WRONG_ONE = /\b(?:isn'?t|is not|not) (?:an? )?[a-z]+(?: [a-z]+)??(?=[, ]+(?:but |she'?s|he'?s|it'?s|she is|he is))/;
const SAYS = /\b(?:is|shes|she's|hes|he's)(?: (?:a|an))? (?=(?:bay|sorrel|chestnut|black|gr[ae]y|palomino|buckskin|dun|grull[ao]|red roan|blue roan|brown|white|mare|gelding|stallion)\b)/;
// A name typed in small letters, when a comma or the end of the line shows where it stops.
const SMALL_NAME = "((?!(?:wrong|not|off|the|a|an)\\b)[a-z][a-z']*(?: [a-z][a-z']*){0,3}?)(?=\\s*(?:[,.;!]|$))";
const FIELD = /\b(?:breed|colou?r|sex|barn name|nickname|foal(?:ed)? year|year foaled|foaled|birth ?year|year of birth|sire|dam)\b|\b(?:is|as) a (?:gelding|mare|stallion)\b/;

// "..., not 07": the old value.
const OLD = /,? (?:and )?not (?:an? )?(?:\d{1,4}|bay|sorrel|chestnut|black|gr[ae]y|palomino|buckskin|dun|roan|mare|gelding|stallion|filly|colt)(?=\s*(?:[.,;!]|$))/;

/** "Fix her birth year, she's a 2008": the one year said. */
function birthYear(draft: Draft): string | undefined {
  const years = draft.find(/\b(?:19|20)\d\d\b/);
  if (!/\b(?:birth ?year|year of birth|foal(?:ed)? year)\b/.test(draft.low) || years.length !== 1) return undefined;
  draft.take(years[0]!);
  draft.claimAll(/\b(?:birth ?year|year of birth|foal(?:ed)? year)\b/);
  return years[0]!.low;
}

/** The value after a field's name, in the member's spelling. */
function after(draft: Draft, label: string, most: number): string | undefined {
  const match = new RegExp(`(?:${label})${LINK}${NAME}`, "du").exec(draft.message) ?? new RegExp(`(?:${label})${LINK}${SMALL_NAME}`, "du").exec(draft.message);
  const at = match?.indices?.[1];
  if (!match || !at || taken({ from: at[0], to: at[1] }, draft.used)) return undefined;
  draft.take({ from: match.index, to: match.index + match[0].length });
  const name = match[1]!.replace(/(^| )(\p{Ll})/gu, (_, gap: string, first: string) => gap + first.toUpperCase());
  return name.length <= most ? name : draft.ask("extra", "That name is too long.");
}

function fill(draft: Draft): Args {
  const barn_name = after(draft, "[Bb]arn name|[Nn]ickname", BARN_MOST);
  const sire = after(draft, "[Ss]ire", PARENT_MOST), dam = after(draft, "[Dd]am", PARENT_MOST);
  draft.claimAll(OLD);
  const year = draft.claim(/\b(?:foal(?:ed)? year|year foaled|foaled|born)(?: (?:to|is|as|in)\b)?:? (\d{4})\b/)?.part(1)?.low ?? birthYear(draft);
  const foal_year = year ? Number(year) : undefined;
  if (foal_year !== undefined && (foal_year < OLDEST || foal_year > Number(draft.today.split("-")[0]))) draft.ask("extra", "What year was the horse foaled?");
  const horse = horseName(draft, true);
  const breed = oneOf(draft, BREEDS, "breed", "Which breed should it be?");
  // "isnt palomino shes a sorrel": the wrong one is dropped.
  draft.claimAll(WRONG_ONE);
  const color = coatOf(draft, COLORS, COAT, "Which color should it be?");
  const sex = oneOf(draft, SEXES, "sex", "Mare, gelding, stallion, filly or colt?");
  draft.claimAll(/\b(?:change|update|fix|correct|make|breed|colou?r|sex|shes|she's|hes|he's)\b/);
  const args = { horse, barn_name, breed, sex, color, foal_year, sire, dam };
  if (Object.values(args).filter((v) => v !== undefined).length < 2) draft.ask("extra", "What should it be changed to? Say it like \"set the color to bay\".");
  return args;
}

export const updateHorse: Spec = {
  key: "update_horse",
  asks: "Change a horse's details",
  words: ["change", "update", "color", "breed", "barn name", "sire", "dam"],
  gate: (low) => /\b(?:change|update|set|fix|correct|make|put)\b/.test(low) && (FIELD.test(low) || SAYS.test(low)) && !/\b(?:goals?|remind|reminder|calendar|ads?|listing|stock|tag|add)\b/.test(low),
  fill,
};
