// What the database's short answers mean, in plain words. An app passes its own words for the ones only it can get.
const COMMON: Record<string, string> = {
  HG_OFF: "This is switched off right now. Nothing was changed.",
  HG_SIGNED_OUT: "Sign in first.",
  HG_NOT_YOURS: "You can't change that one.",
  HG_NOT_FOUND: "That isn't here any more. Reload the page.",
  HG_BAD_KIND: "Pick one from the list.",
  HG_BAD_TIME: "Pick a day that has already happened.",
  HG_BAD_PHONE: "That phone number doesn't look right. Type all the digits.",
  HG_BAD_AMOUNT: "Type how many.",
  HG_ADULTS_ONLY: "An adult has to do this one.",
  HG_ASK_PARENT: "Ask your parent to do this one for you.",
  HG_DAY_LIMIT: "That's the most for one day. Try again tomorrow.",
  HG_CLOSED: "That's closed now.",
};
const LIMIT = /HG_RATE_LIMIT: (\d+)/;
export const TRY_AGAIN = "That didn't go through. Check your signal and try again.";

export function plainProblem(message: string | undefined, own: Record<string, string> = {}): string {
  const text = message ?? "", cap = LIMIT.exec(text), code = /HG_[A-Z_]+/.exec(text)?.[0];
  if (code && own[code]) return own[code];
  if (cap) return `That's more than the most allowed here, ${Number(cap[1]).toLocaleString("en-US")}.`;
  if (/violates check constraint|invalid input syntax|not-null/.test(text)) return "Something in the form isn't right. Check each box and try again.";
  return (code && COMMON[code]) || TRY_AGAIN;
}
