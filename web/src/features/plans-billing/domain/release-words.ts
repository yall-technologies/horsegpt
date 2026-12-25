/** What the member reads after asking for a payout, by the database's answer. */
const WORDS: Record<string, string> = {
  released: "Your payout is on its way through.",
  held: "This payout is still locked. The list above shows what is missing.",
  frozen: "Payouts are paused right now. Your money is still yours; try again later.",
  used: "This payout already went out. A new one needs its own approval.",
  over_limit: "This is over what can go out in one day. We were told and will look at it.",
};
const FAILED = "That didn't go through. Nothing was sent. Try again.";

export const releaseWords = (result: unknown) => WORDS[String(result)] ?? FAILED;
