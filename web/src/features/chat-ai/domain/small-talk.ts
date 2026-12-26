const PASSING = /^(?:hi|hiya|hello|hey|howdy|thanks?|thank you|ok|okay|great|cool|perfect|got it|yes|yep|no|nope|bye|good (?:morning|afternoon|evening|night))\b[^?]{0,30}$/i;

/** "Thanks!" and "good morning" state nothing to look up. */
export const isSmallTalk = (message: string): boolean => PASSING.test(message.trim());
