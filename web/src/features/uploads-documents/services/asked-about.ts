import "server-only";

// "Tell me about Bear" (the "Ask about this horse" button) -> "Bear". null = not that kind of question.
export function askedAbout(message: string): string | null {
  const m = /^tell me about (.{2,80}?)[\s?.!]*$/i.exec(message.trim());
  return m ? m[1] : null;
}
