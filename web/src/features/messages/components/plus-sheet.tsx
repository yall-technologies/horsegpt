import Link from "next/link";
import { Icon } from "@core/ui";
import type { ActionSwitches } from "../services/action-switches";

// The + sheet under the send box: poll, checklist, share an event (each hidden when Admin turns it off).
export function PlusSheet({ threadId, on }: { threadId: string; on: Pick<ActionSwitches, "polls" | "checklists" | "eventsInChat"> }) {
  const items = [
    on.polls && { href: "poll", label: "Poll", icon: "filter" as const },
    on.checklists && { href: "checklist", label: "Checklist", icon: "check" as const },
    on.eventsInChat && { href: "event", label: "Share an event", icon: "calendar" as const },
  ].filter((x): x is { href: string; label: string; icon: "filter" | "check" | "calendar" } => Boolean(x));
  if (items.length === 0) return null;
  return (
    <details className="text-[14.5px]">
      <summary aria-label="More to send" className="inline-flex min-h-11 cursor-pointer items-center gap-1 font-semibold"><Icon name="plus" size={18} />More</summary>
      <ul className="flex flex-wrap gap-2 pt-1">
        {items.map((i) => (
          <li key={i.href}><Link href={`/messages/${threadId}/new/${i.href}`} className="btn btn-secondary min-h-11"><Icon name={i.icon} size={18} />{i.label}</Link></li>
        ))}
      </ul>
    </details>
  );
}
