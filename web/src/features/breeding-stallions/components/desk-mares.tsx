import Link from "next/link";
import { Section, StatusBadge } from "@/components/breeding/bits";
import { lastBred } from "@/lib/breeding/dates";
import { shortDate } from "@/lib/care-dates";
import { money } from "@/lib/data/breeding";
import { methodLabel, type Breeding } from "@/lib/data/breeding-types";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";

/** Mares booked to him, mine and other members'. */
export function DeskMares({ rows, failed, today, addHref }: { rows: Breeding[]; failed: boolean; today: string; addHref: string | null }) {
  return (
    <Section id="book-h" title="Bookings" sub="Mares booked to him. Other members' mares show by the name they gave.">
      {failed ? <ErrorState title="Bookings can't be read right now" body="Try again in a minute." />
        : !rows.length ? <EmptyState icon="heart" title="No bookings yet" body="Bookings from members come in when he is taking bookings. Set that under Seasons." action={addHref ? { label: "Add a booking", href: addHref } : undefined} />
          : (
            <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
              {rows.map((b) => {
                const lb = lastBred(b.bred_dates);
                return (
                  <li key={b.id}>
                    <Link href={`/breeding/${b.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-side md:px-5">
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2"><span className="long-text font-semibold">{b.mare_name ?? "Mare"}</span><StatusBadge status={b.status} asked={b.booking_state} /></span>
                        <span className="block text-[15px] text-muted">{b.season_year} · {methodLabel(b.method)}{lb ? ` · bred ${shortDate(lb, today)}` : ""}{b.fee_cents != null ? ` · ${money(b.fee_paid_cents ?? 0)} of ${money(b.fee_cents)} paid` : ""}</span>
                      </span>
                      <Icon name="chevronRight" className="text-muted" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
    </Section>
  );
}
