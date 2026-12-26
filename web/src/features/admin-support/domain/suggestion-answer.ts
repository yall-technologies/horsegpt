// What staff may save as an answer, and what to say afterwards.
const ANSWER_MAX = 500;
const WHY_MIN = 3;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (s: string) => UUID.test(s);

export type AnswerInput = { id: string; status: string; answer: string; app: string; sameAs: string };

export function checkAnswer(a: AnswerInput, statuses: readonly string[], apps: readonly string[]): string | null {
  if (!isId(a.id)) return "Reload the page and try again.";
  if (!statuses.includes(a.status)) return "Pick a status.";
  if (a.answer.length > ANSWER_MAX) return `Keep the answer under ${ANSWER_MAX} letters.`;
  if (a.status === "not_now" && a.answer.length < WHY_MIN) return "Say why not, so the member knows.";
  if (a.app && !apps.includes(a.app)) return "Pick an app from the list.";
  if (a.sameAs && (!isId(a.sameAs) || a.sameAs === a.id)) return "Pick a different suggestion under Same as.";
  return null;
}

export function toldLine(told: number): string {
  if (told === 1) return "Saved. 1 person was told it is built.";
  if (told > 1) return `Saved. ${told} people were told it is built.`;
  return "Saved. Nobody was sent a note this time.";
}
