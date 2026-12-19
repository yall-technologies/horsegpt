import "server-only";
import { cookies } from "next/headers";
import { safeTz } from "@/lib/care-dates";

/** The member's time zone, from the cookie the care screens set (see components/care/tz-cookie.tsx). */
export async function getTz() {
  return safeTz((await cookies()).get("tz")?.value);
}
