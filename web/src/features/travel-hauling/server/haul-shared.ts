import "server-only";
import { revalidatePath } from "next/cache";
import { getTz } from "@core/config/tz";
import { isYmd, todayIn } from "@/lib/care-dates";
import { isState } from "@/lib/travel/states";
import { HAUL_MAX } from "../components/haul-limits";
import { centsIn, numberIn, text, textOrNull } from "../domain/form";
import { PRICE_KINDS, TRAILER_TYPES, isKey } from "../domain/words";

export function refresh(hauler: string | null = null) {
  revalidatePath("/travel/haul");
  revalidatePath("/travel/haul/requests");
  if (hauler) revalidatePath(`/travel/haul/hauler/${hauler}`);
}
// The one set of checks for posting and editing a post.
export async function readPost(f: FormData) {
  const kind = text(f, "kind");
  const fromState = text(f, "fromState");
  const toState = text(f, "toState");
  const leaveOn = text(f, "date");
  const spaces = numberIn(f, "spaces", 1, HAUL_MAX.horses);
  const price = centsIn(f, "price");
  const priceKind = text(f, "priceKind");
  const trailer = text(f, "trailer");
  if (kind !== "have_room" && kind !== "need_ride") return "Pick 'I have room' or 'I need a ride'.";
  if (!isState(fromState)) return "Pick the state you're leaving from.";
  if (!isState(toState)) return "Pick the state you're going to.";
  if (!isYmd(leaveOn)) return "Pick the day you leave.";
  if (leaveOn < todayIn(await getTz())) return "That day has passed. Pick today or a day coming up.";
  if (spaces === "bad") return `Spaces is a number from 1 to ${HAUL_MAX.horses}.`;
  if (price === "bad") return "Type the price in dollars, for example 250.";
  return {
    post: { kind: kind as "have_room" | "need_ride", fromCity: textOrNull(f, "fromCity", HAUL_MAX.town), fromState, toCity: textOrNull(f, "toCity", HAUL_MAX.town), toState, leaveOn, spaces, notes: textOrNull(f, "notes", HAUL_MAX.notes) },
    extras: { price_cents: price, price_kind: isKey(PRICE_KINDS, priceKind) ? priceKind : null, trailer_type: isKey(TRAILER_TYPES, trailer) ? trailer : null },
  };
}
