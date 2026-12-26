import { limitIn } from "../../../core/policy/limit-in.ts";

// What the database refuses, in words the show office can act on. One list for every action of the app.
const WORDS: [RegExp, string][] = [
  [/HG_ALREADY_RUNNING/, "Runs are saved in this class, so it can't be drawn again. Move riders one at a time instead."],
  [/HG_RIDES/, "This class takes its runs from another one. Score that one."],
  [/HG_OVER_100/, "That adds up to more than 100%. Lower one of them."],
  [/HG_NOT_100: (.+)/, "The percents have to add up to 100."],
  [/HG_NO_RUNS/, "Run the first go before you set up the short go."],
  [/HG_ROUND_OF_ROUND/, "Add rounds to the first class, not to a round."],
  [/HG_BUDDIES/, "Pick at least two entries, and no more than {n}."],
  [/HG_ONE_CLASS/, "Pick entries of one class."],
  [/HG_SCRATCHED/, "That entry is out. Put it back in first."],
  [/HG_RAN/, "This run is already saved, so only the show office can scratch it."],
  [/HG_REWORK/, "Something changed in a class this person won money in. Work out its placings again under Scoring, then pay."],
  [/HG_NO_TIE/, "Nobody is tied for that place."],
  [/HG_NO_NAME/, "Type who gets this money first."],
  [/HG_TOO_MUCH/, "That's more than is left to pay this person."],
  [/HG_VOID/, "That one is already voided."],
  [/payout_checks_no_idx/, "That check number is already used at this event."],
  [/HG_REASON/, "Say why you're changing it. It goes in the change log."],
  [/HG_TOLD/, "The riders already know about this draw."],
  [/HG_TAKEN/, "That sponsor spot is already taken."],
  [/HG_ANSWERED/, "That one already has an answer."],
  [/HG_ADULTS/, "A grown-up has to ask for a sponsor spot."],
  [/HG_GONE/, "That offer is over."],
  [/HG_NOT_ENTERED/, "That offer is for people entered at this event."],
  [/HG_BAD_CODE/, "No open offer has that code. Check it and try again."],
  [/HG_THANKS/, "Thank-you notes are for people who were there, for a few days after the event."],
  [/HG_SCORER_WINS/, "The official scorer already saved this run, so theirs stays."],
  [/HG_NOT_PRODUCER/, "Apply to be a producer first. It's on the Producer page."],
  [/HG_RATE_LIMIT/, "You've reached today's limit of {n}. Try again tomorrow."],
  [/HG_OFF/, "That isn't switched on right now."],
  [/HG_BAD_VALUE|violates check constraint/, "That doesn't look right. Check it and try again."],
  [/HG_NOT_FOUND|HG_BAD_CLASS/, "That isn't there any more. Refresh the page."],
  [/HG_NOT_ALLOWED|row-level security/, "Only this event's office can do that."],
];
export function officeProblem(message: string | undefined): string | null {
  const hit = WORDS.find(([re]) => re.test(message ?? ""))?.[1];
  return hit ? hit.replace("{n}", limitIn(message ?? "") ?? "the limit") : null;
}
