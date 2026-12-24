import "server-only";
import { cookies, headers } from "next/headers";
import { safeTz } from "@/lib/care-dates";

/**
 * The member's time zone: the cookie the care screens set (components/care/tz-cookie.tsx), or on a first visit
 * Vercel's guess from the connection, so the right day shows at once and the screen doesn't redraw.
 */
export async function getTz() {
  return safeTz((await cookies()).get("tz")?.value ?? (await headers()).get("x-vercel-ip-timezone") ?? undefined);
}
