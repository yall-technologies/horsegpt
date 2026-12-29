// A question inside a statement: "it got me wondering what I've paid". It is never something to save.
import { wantsAdvice } from "../cards/advice.ts";
import { splitStory } from "../cards/story.ts";

const INSIDE = /\b(?:wonder(?:ing|ed)?|curious|know|remember|recall|tell me|show me|remind me|figure out|find out|ask(?:ed|ing)?|see|check|confirm|verify|not sure|unsure) (?:about )?(?:what|when|who|whose|which|how|if|whether|where|why)\b/i;

/** Does any part of the message ask? */
export const asksInside = (message: string): boolean => INSIDE.test(message) || wantsAdvice(message) || splitStory(message).story !== "";
