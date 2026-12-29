// Someone else's horse or money. It is never the member's record, and never worth a "want me to save that?".
const WHO = "(?:neighbou?r|friend|buddy|cousin|boss|trainer|roommate|brother|sister|uncle|aunt|coworker|client|boarder)";
const BEAST = "(?:horse|mare|gelding|colt|filly|stud|stallion|pony)";
const OWNED = new RegExp(`\\b(?:${WHO}(?:'s|s'|s)|someone(?: else)?'s|somebody(?: else)?'s) (?:[a-z]+ )?${BEAST}\\b`);
const HAS_ONE = new RegExp(`\\b${WHO}(?: of mine)? (?:has|had|got|bought) (?:a|an) (?:[a-z]+ ){0,2}${BEAST}\\b`);
const STRANGER = /^(?:(?:the|a|this|that|some) (?:guy|lady|man|woman|gal|girl|fella|dude|kid|family|people|folks)\b|(?:guy|lady|man|woman|gal|dude) (?:at|down|from|up|next|in)\b)/;
const THEY_DID = new RegExp(`^(?:my |a |the |our )?${WHO}(?: of mine)? (?:paid|spent|got charged|was charged)\\b`);

// "kay's mare", "her horse": somebody else's unless one of the member's horses is named too.
const THEIR_HORSE = new RegExp(`\\b(?:[a-z]+'s|his|her|their) (?:[a-z]+ )?(?:horse|mare|gelding|stallion)\\b`);
// The member's own body is not a horse's.
const SELF = /\bmy (?:own )?(?:shots?|teeth|vitals|weight|temp|shoes)\b|\brode (?:my |the |a )?(?:bike|bicycle|motorcycle|four ?wheeler|atv|bus|train|mower|tractor)\b/;

/** `mine`: the message also names one of the member's own horses. */
export const theirs = (low: string, mine: boolean): boolean => OWNED.test(low) || HAS_ONE.test(low) || (!mine && [STRANGER, THEY_DID, THEIR_HORSE, SELF].some((p) => p.test(low)));
