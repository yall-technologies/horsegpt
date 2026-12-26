import { limitIn } from "../../../core/policy/limit-in.ts";

// What the database refuses, in words a member can act on. One list for every action of the app.
const WORDS: [RegExp, string][] = [
  [/HG_CLASS_FULL/, "That class is full. Join the waiting list and we'll hold the next open spot for you."],
  [/HG_AGREE/, "Read the entry rules for this event and tick the box first."],
  [/HG_ALREADY_IN: (.+) is already/, "That horse and rider are already in that class. Nothing was sent."],
  [/HG_TOO_MANY/, "That's more than {n} entries at once. Send some now and the rest after."],
  [/HG_ENTRIES_CLOSED/, "Entries aren't open for that class right now."],
  [/HG_MAX_HORSES/, "That rider already has the most horses allowed in that class ({n})."],
  [/HG_NOT_FULL/, "There's room in that class now. Enter it above."],
  [/HG_OFFICE_ONLY/, "Only the show office can change that. Ask them at the office."],
  [/HG_NOT_YOURS|row-level security/, "You can only use a horse you own or ride."],
  [/HG_NO_HORSE/, "Pick your horse, or type its name."],
  [/HG_HAS_PARTNER/, "That entry already has a partner."],
  [/HG_BAD_PARTNER/, "Your partner has to be in the same class."],
  [/HG_NOT_ENTERED/, "Only people who have been to this arena can review it. Add a past entry there first."],
  [/HG_OWN/, "You can't agree with your own correction. Another member has to."],
  [/HG_ANSWERED/, "That question already has an answer, so it stays for others to read."],
  [/HG_OFF/, "That isn't switched on right now."],
  [/HG_RATE_LIMIT/, "You've reached today's limit of {n}. Try again tomorrow."],
  [/HG_BAD_VALUE/, "That doesn't look right. Check it and try again."],
  [/HG_HAS_ENTRIES/, "People have entered that one. Keep it and drop the other."],
  [/HG_EMPTY/, "Add something first."],
  [/HG_NOT_FOUND|HG_BAD_CLASS/, "That isn't there any more. Refresh the page."],
];
export function eventProblem(message: string | undefined): string | null {
  const hit = WORDS.find(([re]) => re.test(message ?? ""))?.[1];
  return hit ? hit.replace("{n}", limitIn(message ?? "") ?? "the limit") : null;
}
