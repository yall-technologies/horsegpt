import "server-only";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { lockMinutes } from "./numbers";

/** Today, the member's time zone, when picks close and the time now: what every race tile needs. */
export async function tileFacts() {
  const [tz, lock] = await Promise.all([getTz(), lockMinutes()]);
  return { tz, lock, today: todayIn(tz), now: new Date().getTime() };
}
