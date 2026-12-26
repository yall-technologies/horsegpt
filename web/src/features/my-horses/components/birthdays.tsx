import Link from "next/link";
import { dueWords, shortDate } from "@/lib/care-dates";
import { horsePage } from "@/lib/horse-ref";
import { Icon } from "@core/ui";
import type { Birthday } from "../domain/birthday";

export function Birthdays({ birthdays, today }: { birthdays: Birthday[]; today: string }) {
  if (!birthdays.length) return null;
  return (
    <section aria-labelledby="birthdays" className="grid gap-2 rounded-[16px] border border-line bg-card px-4 py-3" data-testid="birthdays">
      <h3 id="birthdays" className="flex items-center gap-2"><Icon name="calendar" size={18} />Birthdays coming up</h3>
      <ul>
        {birthdays.map((b) => (
          <li key={b.id}><Link href={horsePage(b.id)} className="flex min-h-12 flex-wrap items-center gap-x-2"><span className="font-semibold long-text">{b.name}</span><span className="text-muted">turns {b.turns} · {dueWords(b.day, today)}, {shortDate(b.day, today)}</span></Link></li>
        ))}
      </ul>
    </section>
  );
}
