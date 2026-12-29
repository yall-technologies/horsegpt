import { taken } from "../../../../../../core/ai/guided/index.ts";
import type { Draft } from "../draft.ts";
import { horseName } from "../horse.ts";
import { oneOf } from "../read-bits.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";
import { BREEDS, COLORS, SEXES } from "./horse-words.ts";

const OLDEST = 1950, BARN_MOST = 60, PARENT_MOST = 120;
const LINK = "(?: (?:to|is|as)\\b)?:? ";
const NAME = "[\"“]?(\\p{Lu}[\\p{L}\\p{N}']*(?: (?:\\p{Lu}[\\p{L}\\p{N}']*|of|the|N))*)[\"”]?";
const FIELD = /\b(?:breed|colou?r|sex|barn name|nickname|foal(?:ed)? year|year foaled|foaled|sire|dam)\b|\b(?:is|as) a (?:gelding|mare|stallion)\b/;

/** The value after a field's name, in the member's spelling. */
function after(draft: Draft, label: string, most: number): string | undefined {
  const match = new RegExp(`(?:${label})${LINK}${NAME}`, "du").exec(draft.message);
  const at = match?.indices?.[1];
  if (!match || !at || taken({ from: at[0], to: at[1] }, draft.used)) return undefined;
  draft.take({ from: match.index, to: match.index + match[0].length });
  return match[1]!.length <= most ? match[1] : draft.ask("extra", "That name is too long.");
}

function fill(draft: Draft): Args {
  const barn_name = after(draft, "[Bb]arn name|[Nn]ickname", BARN_MOST);
  const sire = after(draft, "[Ss]ire", PARENT_MOST), dam = after(draft, "[Dd]am", PARENT_MOST);
  const year = draft.claim(/\b(?:foal(?:ed)? year|year foaled|foaled|born)(?: (?:to|is|as|in)\b)?:? (\d{4})\b/)?.part(1)?.low;
  const foal_year = year ? Number(year) : undefined;
  if (foal_year !== undefined && (foal_year < OLDEST || foal_year > Number(draft.today.split("-")[0]))) draft.ask("extra", "What year was the horse foaled?");
  const horse = horseName(draft, true);
  const breed = oneOf(draft, BREEDS, "breed", "Which breed should it be?");
  const color = oneOf(draft, COLORS, "color", "Which color should it be?");
  const sex = oneOf(draft, SEXES, "sex", "Mare, gelding, stallion, filly or colt?");
  draft.claimAll(/\b(?:change|update|fix|correct|make|breed|colou?r|sex)\b/);
  const args = { horse, barn_name, breed, sex, color, foal_year, sire, dam };
  if (Object.values(args).filter((v) => v !== undefined).length < 2) draft.ask("extra", "What should it be changed to? Say it like \"set the color to bay\".");
  return args;
}

export const updateHorse: Spec = {
  key: "update_horse",
  asks: "Change a horse's details",
  words: ["change", "update", "color", "breed", "barn name", "sire", "dam"],
  gate: (low) => /\b(?:change|update|set|fix|correct|make|put)\b/.test(low) && FIELD.test(low) && !/\b(?:goals?|remind|reminder|calendar|ads?|listing|stock|tag|add)\b/.test(low),
  fill,
};
