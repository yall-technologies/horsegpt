import Link from "next/link";
import { Icon } from "@core/ui/icons";

/** The way back. A linked parent can't open the booking's own page, so the mare's side goes to the board too. */
export function BackToBooking({ id, side }: { id: string; side: "mare" | "stallion" }) {
  return (
    <p className="flex flex-wrap gap-x-5">
      <Link href={`/breeding/${id}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />This breeding</Link>
      <Link href={side === "stallion" ? "/breeding/bookings" : "/breeding"} className="inline-flex min-h-12 items-center font-semibold">{side === "stallion" ? "Bookings" : "Breeding"}</Link>
    </p>
  );
}
