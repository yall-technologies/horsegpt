// What the database refuses, in words a member can act on.
const WORDS: readonly [RegExp, string | ((detail: string) => string)][] = [
  [/HG_MISSING: ([^\n]+)/, (d) => `Fill these in first: ${d}`],
  [/HG_BAD_DATE: ([^\n]+)/, (d) => `Check the day here: ${d}`],
  [/HG_BAD_NUMBER: ([^\n]+)/, (d) => `Check the number here: ${d}`],
  [/HG_TOO_LONG: ([^\n]+)/, (d) => `That's too long here: ${d}`],
  [/HG_BAD_BLANK: ([^\n]*)/, (d) => `The wording has a blank the form doesn't ask for: {${d}}`],
  [/HG_BAD_ENDS/, "It can't end before it starts."],
  [/HG_NEEDS_SOURCE/, "Say which page the wording was read on, and the day."],
  [/HG_DAY_LIMIT/, "That's the most for one day. Try again tomorrow."],
  [/HG_NOT_YOURS/, "Only a horse's owner can do that. You can describe the horse in words instead."],
  [/HG_ADULTS/, "This is between adults. For somebody under 18, name their parent or guardian."],
  [/HG_NO_MEMBER/, "That member can't be reached. Pick somebody else, or print the paper."],
  [/HG_MAKER_ONLY/, "Only the person who made this paper changes it."],
  [/HG_SELF/, "Pick somebody other than yourself."],
  [/HG_CHANGED/, "The paper changed since you opened it. Refresh the page and read it again."],
  [/HG_PLAN_CHANGED/, "The plan changed since you opened it. Refresh the page and read it again."],
  [/HG_HORSE_MOVED/, "This horse has another owner now, so this paper can't be signed. Its new owner can start one."],
  [/HG_NOT_SENT/, "This paper isn't open for signing."],
  [/HG_SENT/, "This paper was already sent."],
  [/HG_SIGNED/, "This paper is finished. Start a new one from it to change something."],
  [/HG_OFF/, "This is switched off right now. Nothing was lost."],
  [/HG_NOT_FOUND|HG_NOT_MEMBER/, "That wasn't found. Refresh the page."],
];
export function paperProblem(message: string): string | null {
  for (const [test, words] of WORDS) {
    const m = test.exec(message);
    if (m) return typeof words === "string" ? words : words(m[1] ?? "");
  }
  return null;
}
