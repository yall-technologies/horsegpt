export type ParentLink = { id: string; name: string; handle: string | null; i_am_parent: boolean; relationship: "parent" | "legal_guardian"; state: "asked" | "checking" | "linked"; asked_at: string };
export type FollowLock = { teen: string; name: string; locked: boolean; followers: number; following: number };
export type ParentCheck = {
  id: string; teen: string; teen_no: number; adult: string; adult_no: number; adult_since: string; same_last_name: boolean; relationship: ParentLink["relationship"];
  invited_by_them: boolean; kids: number; reports: number; asked_at: string; accepted_at: string; connected: boolean; blocked_by: "teen" | "adult" | "both" | null;
};
export const PARENT_PATH = "/parent";
export const MY_PARENT_PATH = "/settings/parent";
export const PARENT_CHECKS_PATH = "/admin/parents";

const SAYS: [RegExp, string][] = [
  [/HG_OFF/, "Connecting a parent isn't open yet."],
  [/HG_NOT_MINOR/, "This is for riders under 18."],
  [/HG_ADULT_ONLY/, "A parent or guardian has to be 18 or older."],
  [/HG_ASK_LIMIT/, "You've asked a few times today. Try again tomorrow."],
  [/HG_PARENT_MAX/, "That's the most parents one account can have. Ask our team if you need more."],
  [/HG_ALREADY/, "You already asked them. They'll see it in their notices."],
  [/HG_OWN_ITEM/, "This one is about you, so somebody else on the team has to check it."],
  [/HG_BLOCKED/, "One of them has blocked the other, so they can't be connected."],
  [/HG_REASON/, "Say how you checked."],
  [/HG_NOT_FOUND/, "We couldn't find that. Check the name, or reload the page."],
];
/** What a database answer means, in plain words. */
export function parentSays(message: string): string {
  return SAYS.find(([code]) => code.test(message))?.[1] ?? "That didn't work. Try again.";
}
