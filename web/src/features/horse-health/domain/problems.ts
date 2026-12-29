// The database's short answers in plain words. A limit it names ("HG_RATE_LIMIT: 20 at most") is shown as it is set today.
const WORDS: Record<string, string> = {
  HG_NOT_FOUND: "That isn't here any more. Reload the page.",
  HG_NOT_YOURS: "You can see this, but you can't change it. Ask the owner.",
  HG_STALE: "Somebody changed this record while you had it open. Reload the page to see it, then make your change.",
  HG_CLOSED: "This is switched off right now.",
  HG_BAD_TIME: "Pick a time that hasn't passed yet.",
  HG_ALREADY: "That's done already.",
  HG_BAD_KIND: "Pick an area from the list.",
};
const LIMIT = /HG_RATE_LIMIT: (\d+) at most/;
export const TRY_AGAIN = "That didn't go through. Check your signal and try again.";

export function problemText(message: string | undefined, daily = "You've done that a lot today. Try again tomorrow."): string {
  const text = message ?? "";
  const cap = LIMIT.exec(text);
  if (cap) return `You already have ${cap[1]}, which is the most. Take one out first.`;
  if (/_LIMIT/.test(text)) return daily;
  const code = /HG_[A-Z_]+/.exec(text)?.[0];
  return (code && WORDS[code]) || TRY_AGAIN;
}
