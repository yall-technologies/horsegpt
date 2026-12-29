// A worry about a horse, or a question that wants advice. Never answered with a record card: the ordinary flow has the vet rules.
import { plainWords } from "../../../../../core/ai/plain-words.ts";

const WORRY = new RegExp(
  " (?:colic\\w*|sick|sickly|ill|fever\\w*|feverish|lame|lameness|limp\\w*|favou?ring|bleed\\w*|blood|chok\\w*|founder\\w*|laminitis|hurt\\w*|injur\\w*|wound\\w*|"
  + "swoll\\w*|swell\\w*|cough\\w*|wheez\\w*|diarr?h\\w*|seizure\\w*|collaps\\w*|thrash\\w*|rolling|pawing|lethargic|dull|sore\\w*|pain|painful|abscess\\w*|"
  + "snotty|runny nose|shak\\w*|shiver\\w*|sweat\\w*|poison\\w*|bit(?:e|ten)? by|snake\\w*|stocked up|off feed|off his feed|off her feed|off water|"
  + "(?:not|won't|wont|isn't|isnt|hasn't|hasnt|can't|cant|stopped|quit) (?:been )?(?:eat\\w*|drink\\w*|poop\\w*|pass\\w*|get\\w* up|stand\\w*|walk\\w*|breath\\w*|act\\w* right)|"
  + "no manure|laying down|lying down|is down|went down|something(?:'s| is) wrong|not right|acting (?:weird|funny|off|strange)|emergency|dying|died|dead) ",
);
const ADVICE = / (?:how often|how do|how to|how should|how can|why|should i|should we|can i give|can i feed|is it (?:ok|okay|safe|normal)|what do i do|what should|do you (?:think|recommend)|what is a|what's a|what are the|normal (?:temp\w*|pulse|heart rate|weight|breathing)) /;

/** Asking about something already on the books ("how much was the lameness exam"), not about a horse right now. */
const ON_THE_BOOKS = / (?:(?:lameness|colic|injury|wound) (?:exam|visit|bill|call)|when .* was (?:lame|sick|hurt|colicky)|what did the vet say when) /;

/** `emergency`: the Admin setting ai_emergency_words as phrases (emergencyPhrases). */
export function worried(message: string, emergency: readonly string[] = []): boolean {
  const said = plainWords(message);
  if (emergency.some((p) => said.includes(p))) return true;
  return !ON_THE_BOOKS.test(said) && (WORRY.test(said) || ADVICE.test(said));
}
