import { limitIn } from "@core/policy";
import { YOUTH_RULE_TEXT } from "@/lib/social-core";

// What each refusal from the travel database functions means, in plain words.
const WORDS: [RegExp, string | ((n: string | null) => string)][] = [
  [/youth_rule/, YOUTH_RULE_TEXT],
  [/HG_YOUNG/, "Hauls with a rider under 18 aren't reviewed."],
  [/HG_DM_NOT_ALLOWED/, "You can't reach this member here."],
  [/HG_RATE_LIMIT/, (n) => `That's the limit for one day${n ? ` (${n})` : ""}. Try again tomorrow.`],
  [/HG_LIMIT/, (n) => `You've reached the most you can keep${n ? ` (${n})` : ""}. Remove one first.`],
  [/HG_FULL/, "There aren't enough spaces left on this haul."],
  [/HG_NEED_PRICE/, "Put in your price. Use 0 if you'd do it for free."],
  [/HG_WRONG_STEP/, "This changed since you opened it. Reload the page to see where it stands."],
  [/HG_TOO_SOON/, "You can mark it done once the haul has happened."],
  [/HG_OWN_ITEM/, "That's your own post."],
  [/HG_OFF/, "This is switched off right now."],
  [/HG_NOT_FOUND/, "That isn't there any more."],
  [/HG_NOT_YOURS|HG_ADMIN_ONLY/, "You can't change this one."],
  [/HG_BAD_VALUE/, "That doesn't look right. Check what you typed."],
  [/HG_EMPTY/, "Write something first."],
  [/haul_requests_once_idx/, "You already have a request open on this post."],
  [/packing_lists_owner_id_name_key/, "You already have a list with that name."],
  [/weather_places_owner_id_label_key/, "That place is already on your list."],
  [/trip_horses_trip_id_animal_id_key/, "That horse is already on this trip."],
];

export function travelError(message: string | null | undefined, fallback = "That didn't save. Check your signal and try again."): string {
  const hit = WORDS.find(([re]) => re.test(message ?? ""));
  if (!hit) return fallback;
  return typeof hit[1] === "string" ? hit[1] : hit[1](limitIn(message ?? ""));
}
