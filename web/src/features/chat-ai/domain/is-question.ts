// "How do I split $900 three ways?" wants an answer. "Split $900 three ways" and "Can you remind me to..." want something done.
const HELLO = /^[\s¿¡"']*(?:(?:hey|hi|hello|ok|okay|so|please|hola|oye)[\s,!.]+)*/i;
const STARTS = [
  "how|what|why|where|which|who|should|is|are|was|were|does|did|has|am",
  "when(?=(?:'s|\\s+(?:is|are|was|were|do|does|did|will|should|can|could|would))\\b)",
  "do(?=\\s+(?!an?\\b|the\\b|it\\b|this\\b|that\\b))", "have(?=\\s+(?:i|we|you|they)\\b)",
  "(?:can|could|may|would)\\s+(?:i|we)", "(?:(?:can|could|would|will)\\s+you\\s+(?:please\\s+)?)?(?:explain|describe|tell\\s+me|show\\s+me\\s+how)",
  "i\\s+(?:want|need|would\\s+like)\\s+to\\s+know", "i'd\\s+like\\s+to\\s+know",
  "qué|que|cómo|como|cuál|cuáles|cuánto|cuándo|dónde|quién|por qué",
].join("|");
const QUESTION = new RegExp(`^(?:${STARTS})(?=[\\s',?]|$)`, "i");
const FAVOR = /^(?:can|could|would|will)\s+you\b/i;

export function isQuestion(said: string): boolean {
  const text = said.replace(HELLO, "").trim();
  if (QUESTION.test(text)) return true;
  // "Would it be fair to split $900?" is one too. "Could you split $900 with Pat?" and "Remind me to feed?" are not.
  return text.endsWith("?") && !FAVOR.test(text) && !/\bremind\s+me\b/i.test(text);
}
