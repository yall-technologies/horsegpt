// Wants advice or general horse knowledge. A record of their own horse is no answer to it, so the ordinary chat takes it.
const ADVICE = new RegExp([
  "\\b(?:should|shouldn't|shouldnt|ought(?!a)|recommend\\w*|advice|advisable)\\b", "\\b(?:do|would|did) (?:you|u|ya|y'all|yall) (?:think|reckon|suggest|say|figure|do|feed|use)\\b", "\\b(?:good|bad|smart|dumb) idea\\b",
  "\\bis it (?:ok|okay|safe|normal|bad|good|better|worth|true|too)\\b", "\\b(?:what's|whats|what is|is that|is this|is) (?:a |the )?(?:normal|average|typical|healthy|safe|best|right (?:amount|dose|weight))\\b", "\\bbest (?:way|time|kind|wormer|feed|hay|thing)\\b",
  "\\bhow (?:do|can|would) (?:you|u|i|we|people|folks)\\b(?! (?:look|stand))", "\\bhow (?:do|to)\\b(?! (?:the|my|our))", "\\bwhy (?:is|are|do|does|did|would|won't|wont)\\b", "\\bwhat (?:causes|does it mean|happens if|if)\\b", "\\bcan (?:i|you|we|he|she|they|a|an|horses?) (?:feed|give|ride|use|eat|have|take|mix|get)\\b",
  "\\bhow (?:often|much|long|many) (?:does|do|should|would|can|is|will) (?:a|an|it|one|most|people|folks|horses?|you)\\b", "\\b(?:usually|typically|customarily|generally|on average|as a general|general interest|general information)\\b", "\\b(?:going rate|fair price)\\b",
].join("|"), "i");
/** "When should he be due again" is about the calendar. "Would you be so good" is only manners. */
const NOT_ADVICE = /\bwhen (?:should|ought)\b[^?]*\b(?:due|next|again)\b|\b(?:would|could|can) (?:you|u) (?:be so|kindly|please|tell|give|show|say|check|confirm|look)\b[^?.]*?/gi;

export const wantsAdvice = (message: string): boolean => ADVICE.test(message.replace(/\u2019/g, "'").replace(NOT_ADVICE, " "));
