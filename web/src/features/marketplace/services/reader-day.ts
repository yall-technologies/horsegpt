import "server-only";
import { getTz } from "@core/config/tz";

/** The date alone, as it is where the reader lives. */
export async function readerDay() {
  const timeZone = await getTz();
  return (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone });
}
