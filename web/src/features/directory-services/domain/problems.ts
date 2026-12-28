// The database's short answers in plain words. A limit it names ("HG_LIMIT: 5 at most") is shown as it is set today.
const WORDS: Record<string, string> = {
  HG_SIGN_IN: "Sign in first.",
  HG_NOT_YOURS: "Only the business can change that.",
  HG_NOT_FOUND: "That isn't here any more. Reload the page.",
  HG_OFF: "This part is switched off right now. Nothing was changed.",
  HG_ADULTS: "Asking for quotes is for adults. Ask your parent to send it from their account.",
  HG_PICK_ONE: "Pick at least one business, or send it to every pro nearby.",
  HG_NO_QUOTES: "One of those businesses isn't taking quote requests. Take it out and send it again.",
  HG_FULL_DAY: "That travel day is full or already passed.",
  HG_CLOSED: "This one is already closed.",
  HG_EMPTY: "Add at least one line with a price.",
  HG_BAD_DAY: "Check the day. It has to be a real day that hasn't passed.",
  HG_LATE_QUOTE: "That quote ran out. Ask them to send it again.",
  HG_BAD_WORD: "Pick one from the list.",
  HG_BAD_TIMES: "Check the hours: each day needs a start and a later end.",
  HG_BAD_FIX: "That fix can't be used as written. Say no to it and change the page yourself.",
  HG_NOT_A_MEMBER: "That person has to be a client with a HorseGPT account first.",
  HG_TOO_SOON: "You can say that once the time has passed.",
  HG_TOO_LATE: "It's too close to the time to move it. Message them instead.",
  HG_NEEDS_ADDRESS: "Add the address they should come to.",
  HG_TAKEN: "Someone just took that time. Pick another one.",
  HG_DUP: "You already asked for this time.",
  HG_OWN: "This is yours, so you can't book it.",
  HG_OWN_REVIEW: "You can't review or vote for your own business.",
  HG_NO_VOTE: "That page needs a kind and a state before it can get votes.",
  HG_WHY: "Say why first. It goes in the record.",
};
const LIMIT = /HG_LIMIT: (\d+) at most/;
export const TRY_AGAIN = "That didn't save. Check your signal and try again.";
export const DAILY = "You've done that a lot today. Try again tomorrow.";
/** A value the table itself turned down: too long, too short, or not the right shape. */
const BAD_VALUE = new Set(["23514", "22P02", "22007", "22008", "23502", "22003"]);

export function problemText(message: string | undefined, code?: string): string {
  const text = message ?? "";
  const cap = LIMIT.exec(text);
  if (cap) return `${cap[1]} is the most right now. Take one out first.`;
  const word = /HG_[A-Z_]+/.exec(text)?.[0];
  if (word && WORDS[word]) return WORDS[word];
  if (/_LIMIT/.test(text)) return DAILY;
  if (code && BAD_VALUE.has(code)) return "Something you wrote is too short, too long or not in the right form. Check each box and try again.";
  return TRY_AGAIN;
}
