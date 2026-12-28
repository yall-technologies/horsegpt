import { limitIn } from "../../../core/policy/limit-in.ts";

// What the database refuses, in words a member can act on. One list for every action of the app.
const WORDS: [RegExp, string][] = [
  [/stock_animals_tag_idx/, "There is already an animal with that tag."],
  [/stock_animals_official_idx/, "Another animal already has that official ID."],
  [/stock_herds_name_idx/, "There is already a herd with that name."],
  [/HG_ALREADY_FOR_SALE/, "One of those animals is already in an ad. Open that ad, or leave the animal out."],
  [/HG_ON_HOLD/, "{n} of those animals still have medicine in them. Wait until they are clear, or tick the box to sell anyway."],
  [/HG_SALE_PRICE/, "A sale price is kept for one of those animals. Only someone who may see money can change it back. Ask the owner."],
  [/HG_OWNER_SELLS/, "Only the owner can put stock up for sale."],
  [/HG_GONE/, "One of those animals is already sold, retired or gone."],
  [/HG_NO_STOCK/, "Pick at least one animal you can log for."],
  [/HG_BAD_PARENT/, "A mother or father has to be another animal on the same owner's list."],
  [/HG_LIST_FULL/, "That list is full ({n}). Take one out first."],
  [/HG_HERDS_FULL/, "You have {n} herds open, the most there can be. Close one first."],
  [/HG_TOO_MANY/, "That's more than {n} animals at once. Do some now and the rest after."],
  [/HG_RATE_LIMIT/, "You've reached today's limit of {n}. Try again tomorrow."],
  [/HG_SAME_PLACE/, "The herd is already there."],
  [/HG_BAD_DAY/, "That day hasn't come yet. Pick today or before."],
  [/HG_OFF/, "That isn't switched on right now."],
  [/HG_EMPTY/, "Add something first."],
  [/HG_NOT_YOURS|row-level security/, "You don't have the right to change that. Ask the owner."],
  [/HG_BAD_VALUE|violates check constraint/, "One of those doesn't look right. Check it and try again."],
  [/HG_NOT_FOUND/, "That isn't there any more. Refresh the page."],
];
export function stockProblem(message: string | undefined): string | null {
  const hit = WORDS.find(([re]) => re.test(message ?? ""))?.[1];
  return hit ? hit.replace("{n}", limitIn(message ?? "") ?? "the limit") : null;
}
