import { limitIn } from "../policy/limit-in.ts";

// What the database refuses, in words a member can act on. Shared by the small apps; a code an app words its own way comes first.
export type Words = readonly (readonly [RegExp, string])[];
const WORDS: Words = [
  [/HG_RATE_LIMIT/, "You've reached today's limit of {n}. Try again tomorrow."],
  [/HG_TOO_MANY/, "That's the most allowed ({n}). Take one away first."],
  [/HG_NO_MEMBER/, "Nobody has that @name. Check the spelling, or send them an invite first."],
  [/HG_PARENT/, "That needs their linked parent."],
  [/HG_ADULT/, "Only an adult can do that."],
  [/HG_OFF/, "That isn't switched on right now."],
  [/HG_NOT_YOURS|row-level security|permission denied/, "You don't have the right to change that here. Ask the person who runs it."],
  [/HG_BAD_VALUE|check constraint|invalid input|out of range/, "That doesn't look right. Check what you typed and try again."],
  [/HG_NOT_FOUND|violates foreign key/, "That isn't there any more. Refresh the page."],
  [/duplicate key/, "That's already saved."],
];
export function problemWords(message: string | undefined, own: Words = []): string | null {
  const hit = [...own, ...WORDS].find(([re]) => re.test(message ?? ""))?.[1];
  return hit ? hit.replace("{n}", limitIn(message ?? "") ?? "the limit") : null;
}
