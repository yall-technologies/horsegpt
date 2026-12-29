// An AI's instructions come in two parts. The first is the same for every question, so the AI can remember it and start
// answering sooner. What belongs to one question (this member, the page, saved facts, Help) comes after this line.
// scripts/mac_ai/two_parts.py splits on the same line for our own machine.
export const QUESTION_PART = "\n\n=== For this question only ===\n";

export const instructions = (always: string[], thisQuestion: (string | null | undefined)[]): string => {
  const now = thisQuestion.filter(Boolean).join("").trim();
  return always.join("") + (now ? QUESTION_PART + now : "");
};
