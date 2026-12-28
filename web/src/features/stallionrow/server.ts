import "server-only";
import { redirect } from "next/navigation";

/** StallionRow's old address. Its tanks, bookings and season records are part of Breeding and stallions now. */
export function StallionRowPage() {
  redirect("/breeding");
}
