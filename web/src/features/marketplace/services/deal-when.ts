import "server-only";
import { getTz } from "@core/config/tz";

/** Dates and times in the member's own time zone. */
export async function dealWhen() {
  const timeZone = await getTz();
  return (iso: string | Date) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone });
}
