import { fold, type DescribedHorse } from "../../pieces/index.ts";
import type { Draft } from "../draft.ts";
import { horsesNamed, label, sayName } from "../horse.ts";
import type { Args } from "../types.ts";
import type { Spec } from "../spec.ts";

// The same size as TEXT.story in my-horses, which one feature may not import from another.
const STORY_MOST = 2000;

const PAGE = "(?:story|about|bio)";
const ASKED = new RegExp(`\\b(?:write|rewrite)\\b.*\\b${PAGE}\\b|\\b(?:make|set|change|update|put|fix)\\b.*(?:'s ${PAGE}\\b|\\b(?:story|about (?:section|text|blurb|page)|bio)\\b)`);
const NOT_THIS = /^(?:how|what|when|where|why|who|which|do|does|did|is|are|was|should|am|has|have)\b|\bwrite (?:it |this |that )?down\b|\bmilestones?\b|\b(?:add|put|save|log)\b[^:]*\b(?:to|in|on)\b[^:]*\bstory\b|\btraining plan\b/;
// Where the member's own words begin.
const OWN_WORDS = new RegExp(`\\b${PAGE}\\b[^:\\n]{0,40}?(?::|\\s-\\s|\\b(?:say|says|saying|to read|should read|should be)\\b\\s*:?)`);
const HEAD = /\b(?:write|rewrite|make|set|change|update|put|fix|up|story|about|bio|section|text|blurb|page|say|says|saying|read|should|be|new|short|little)\b/;
const NOUNS = new Set(["mare", "gelding", "stallion", "colt", "filly"]);

/** The message up to where the member's own words begin. */
export const ownHead = (message: string): string => {
  const at = OWN_WORDS.exec(fold(message));
  return at ? message.slice(0, at.index + at[0].length) : message;
};

const an = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a");

/** Sentences made only of what is on the horse's record. Null when only the name is there. */
function fromRecord(horse: DescribedHorse): string | null {
  const call = label(horse), color = horse.color?.trim().toLowerCase(), breed = horse.breed?.trim();
  const sex = horse.sex && NOUNS.has(horse.sex) ? horse.sex : undefined;
  const lines: string[] = [];
  if (sex) {
    const words = [color, breed, sex].filter(Boolean).join(" ");
    lines.push(`${call} is ${an(words)} ${words}.`);
  } else {
    if (color) lines.push(`${call}'s color is ${color}.`);
    if (breed) lines.push(`${call}'s breed is ${breed}.`);
  }
  if (horse.foalYear) lines.push(`${call} was foaled in ${horse.foalYear}.`);
  if (!lines.length) return null;
  const full = horse.name.trim();
  return [...(full.toLowerCase() === call.toLowerCase() ? [] : [`${full} goes by ${call}.`]), ...lines].join(" ");
}

/** The member's words as typed, without quote marks around all of them. */
const typed = (text: string) => text.trim().replace(/^["\u201c]([^"\u201c\u201d]*)["\u201d]$/, "$1").trim();

function fill(draft: Draft): Args {
  const lead = draft.find(OWN_WORDS)[0];
  let own: string | undefined;
  if (lead) {
    own = typed(draft.message.slice(lead.to));
    draft.take({ from: lead.to, to: draft.message.length });
  }
  const named = horsesNamed(draft);
  if (named.length !== 1) draft.ask("horse", named.length ? `I can write one horse at a time. Which one first: ${named.map(label).join(" or ")}?` : "Which horse is this for?");
  const horse = draft.horses.find((h) => h.id === named[0]!.id)!;
  draft.claimAll(HEAD);
  const reply = draft.answers.about === undefined ? undefined : typed(draft.answers.about);
  const about = reply ?? (lead ? own : fromRecord(horse));
  if (!about) return draft.ask("about", `What should ${label(horse)}'s About say?`);
  if (about.length > STORY_MOST) return draft.ask("about", `That is longer than ${STORY_MOST} characters. Send a shorter version.`);
  return { horse: sayName(draft, horse), about };
}

export const writeHorseStory: Spec = {
  key: "write_horse_story",
  asks: "Write a horse's story",
  words: ["story", "about", "bio", "write story"],
  gate: (low) => ASKED.test(low) && !NOT_THIS.test(low),
  leads: true,
  ownWords: (low) => {
    const at = OWN_WORDS.exec(low), head = at ? low.slice(0, at.index + at[0].length) : "";
    return !!at && ASKED.test(head) && !NOT_THIS.test(head);
  },
  fill,
};
