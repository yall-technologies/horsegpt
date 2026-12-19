import Link from "next/link";
import type { ChatButton } from "../domain/button";

// A card's buttons under its message: each opens the owning app's own screen, where the real step (offer, booking,
// RSVP, payment) happens and is confirmed.
export function MessageButtons({ buttons }: { buttons: ChatButton[] }) {
  return (
    <div className="flex flex-wrap gap-2 border-t border-line pt-2" role="group" aria-label="Actions">
      {buttons.map((b) => (
        <Link key={`${b.kind}-${b.path}`} href={b.path} className={b.kind === "open" ? "btn btn-secondary min-h-11" : "btn btn-primary min-h-11"}>{b.label}</Link>
      ))}
    </div>
  );
}
