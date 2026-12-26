// The database's refusals in plain words. The code before the colon picks the words; the number in a limit's message is the live Admin setting.
export const TRY_AGAIN = "That didn't save. Check your signal and try again.";

const WORDS: [RegExp, string][] = [
  [/HG_RATE_LIMIT/, "You've done a lot of these today. You can do more tomorrow."],
  [/HG_FILE/, "That file didn't upload properly. Pick it again and retry."],
  [/HG_TEAM/, "Everyone you pick has to be on that team."],
  [/HG_NOT_YOURS/, "You can't change that."],
  [/HG_NOT_FOUND/, "That isn't available any more."],
  [/HG_STEPS/, "Check each line. Something is missing or too long."],
  [/HG_OWN_COURSE/, "You can't review your own course."],
  [/HG_TAKE_FIRST/, "Finish at least one lesson, then leave a review."],
  [/HG_NOT_FINISHED/, "Finish every lesson and pass the quiz first."],
  [/HG_FULL/, "Every seat is taken."],
  [/HG_OVER/, "That live lesson is over or was called off."],
  [/HG_LOCKED/, "This live lesson comes with the course. Get the course first."],
  [/HG_PAST/, "Pick a time that hasn't passed yet."],
  [/HG_TOO_FAR/, "That date is too far ahead."],
  [/HG_NO_PEOPLE/, "Pick at least one person."],
  [/HG_NO_CARDS/, "Add at least one card with a front and a back."],
  [/HG_NO_TEXT/, "There are no words to keep in that. Try a different file or paste the text."],
  [/HG_SAME/, "That document is already in this vault."],
  [/HG_LINK/, "That link isn't a full web address. It should start with https://"],
  [/row-level security|permission denied/i, "You can't change that."],
  [/check constraint|violates|invalid input/i, "Something in the form is missing, too long or not allowed. Check it and try again."],
];
// These carry their own number, so the member sees the real limit.
const WITH_NUMBER = /HG_(?:\w+_LIMIT|TOO_LONG|SEATS|PATH_SIZE|TITLE): ([^\n]+)/;

export function problemText(message: string | null | undefined): string {
  const m = message ?? "";
  if (!/HG_RATE_LIMIT/.test(m)) {
    const own = WITH_NUMBER.exec(m)?.[1];
    if (own) return `${own.charAt(0).toUpperCase()}${own.slice(1)}.`;
  }
  return WORDS.find(([re]) => re.test(m))?.[1] ?? TRY_AGAIN;
}
