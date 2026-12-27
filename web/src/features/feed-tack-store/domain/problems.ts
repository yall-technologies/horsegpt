import { limitIn } from "../../../core/policy/limit-in.ts";

// What the database refuses in a feed and tack store, in words a person can act on. The shop's own words cover the rest.
const WORDS: [RegExp, string][] = [
  [/HG_BAD_TAX/, "A tax rate is 0 to 20 percent."],
  [/HG_BAD_DAYS: a statement day/, "Pick a statement day from 1 to 28."],
  [/HG_BAD_DAYS: how often/, "Say how often, from 1 to 365 days, and the next day."],
  [/HG_BAD_DAYS/, "Days to pay go from 0 to 120."],
  [/HG_BAD_NUMBER/, "Check the numbers and try again."],
  [/HG_NOT_COUNTED/, "Count it first, then you can move it."],
  [/HG_SOLD_OUT: only (\d+) there/, "There are only {x} there."],
  [/HG_NO_ZONE/, "The store doesn't deliver there."],
  [/HG_ZONE_MIN: (\$[\d,.]+)/, "The smallest order the store delivers there is {x}."],
  [/HG_BAD_DAY: pick a day/, "Pick a day from today on."],
  [/HG_BAD_DAY/, "The store doesn't deliver there that day."],
  [/HG_NO_ACCOUNT: you/, "You don't have an open house account at this store."],
  [/HG_NO_ACCOUNT/, "That house account isn't at this store."],
  [/HG_OVER_LIMIT/, "This goes past the limit on your house account. Pay some off, or pay another way."],
  [/HG_NOT_MEMBER/, "They have to pick your store as theirs first."],
  [/HG_NO_PAGE/, "Tie your shop to a business page first, so statements have books to go in."],
  [/HG_NOT_ALLOWED: house account money/, "Payments, credits and statements need the right to see money on the business page. Ask its owner."],
  [/HG_BAD_DEPOSIT/, "A deposit can't be more than the price."],
  [/HG_NO_CAP/, "Set the most an automatic order may cost."],
  [/HG_OVER_CAP/, "It costs more than the most you set, so it wasn't sent."],
  [/HG_ADULTS_ONLY: a house account/, "A house account needs an adult."],
  [/HG_ADULTS_ONLY: orders that send/, "Orders that send themselves need an adult."],
  [/HG_ANSWERED: this account has/, "This account has somebody else's charges on it. Open a new account for this person."],
  [/HG_ANSWERED: they already have/, "They already have an account here."],
  [/HG_EMPTY: nothing new/, "There's nothing new to bill."],
  [/HG_EMPTY: what are you/, "Write what you're ordering in."],
  [/HG_EMPTY: say why/, "Say why it couldn't be delivered."],
  [/HG_EMPTY: how many/, "Say how many."],
  [/HG_BAD_KIND/, "Pick how they paid."],
  [/HG_BAD_NAME: who/, "Write who it's for."],
  [/HG_BAD_STEP: this is already/, "This is already on a statement. Change it on the statement in Money."],
  [/HG_BAD_STEP: already delivered/, "This one is already delivered."],
  [/HG_RATE_LIMIT: .*(places|areas|house accounts|stops|repeat orders)/, "That's the most you can have ({n})."],
  [/HG_NO_PRICE: check the price/, "Check the price and how many."],
];
export function counterProblem(message: string | undefined): string | null {
  const text = message ?? "";
  const hit = WORDS.find(([re]) => re.test(text));
  return hit ? hit[1].replace("{x}", hit[0].exec(text)?.[1] ?? "").replace("{n}", limitIn(text) ?? "the limit") : null;
}
