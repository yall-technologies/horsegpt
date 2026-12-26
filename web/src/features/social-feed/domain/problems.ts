// The database's short answers in plain words. A limit it names ("HG_RATE_LIMIT: 3 at most") is shown as it is set today.
const WORDS: Record<string, string> = {
  HG_NOT_YOURS: "You can't change that one.",
  HG_NOT_FOUND: "That isn't here any more. Reload the page.",
  HG_TOO_LONG: "That's too long. Make it shorter and send it again.",
  HG_TOO_MANY_FILES: "That's more photos or videos than one post can hold.",
  HG_EMPTY: "Write something or add a photo first.",
  HG_BAD_POLL: "A poll needs at least two answers.",
  HG_BAD_TIME: "Pick a day and time that hasn't passed yet.",
  HG_NO_LINKS: "This group doesn't allow links in posts. Take the link out and send it again.",
  HG_NOT_MEMBER: "Join the group first, then post in it.",
  HG_DM_NOT_ALLOWED: "You can't post in this group: members under 18 are only in groups with people they already know.",
  HG_CLOSED: "That's closed now.",
  HG_SAME_NAME: "You already have a list with that name.",
  HG_TOO_YOUNG: "Contact details are never shared for members under the age set by HorseGPT.",
  HG_OPTED_OUT: "You opted out of sharing with every business. Change that on Who has me first.",
  HG_ANSWER_ALL: "Answer every question first.",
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
