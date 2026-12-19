import Link from "next/link";
import { Icon } from "@core/ui";
import { comeBackReads } from "../services/come-back-reads";

// Today's birthday nudges in the inbox: friends who share their birthday, and my horses foaled on this day.
export async function BirthdayNudges() {
  const { nudges } = await comeBackReads({ nudges: true });
  if (!nudges.length) return null;
  return (
    <ul aria-label="Birthdays today" className="grid gap-2 py-2">
      {nudges.map((n) => (
        <li key={`${n.kind}-${n.id}`} className="flex flex-wrap items-center gap-3 rounded-[14px] border border-gold-line bg-gold-soft px-4 py-2">
          <Icon name="calendar" className="text-gold-ink" />
          <span className="flex-1">{n.kind === "horse" ? `${n.name} turns ${n.years} today.` : `It's ${n.name}'s birthday today.`}</span>
          {n.kind === "member" && n.memberNo && <Link href={`/messages/new?member=${n.memberNo}`} className="inline-flex min-h-11 items-center font-semibold">Send a message</Link>}
          {n.kind === "horse" && <Link href={`/horses/${n.id}`} className="inline-flex min-h-11 items-center font-semibold">See {n.name}</Link>}
        </li>
      ))}
    </ul>
  );
}
