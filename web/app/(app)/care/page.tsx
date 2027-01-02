import type { Metadata } from "next";
import Link from "next/link";
import { HorseStatus } from "@/components/care/due-list";
import { TzCookie } from "@/components/care/tz-cookie";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { careContext } from "@/lib/data/context";

export const metadata: Metadata = { title: "Health and schedule" };

// Every horse with what's due next. Opens each horse's health and schedule.
export default async function CareIndex() {
  const c = await careContext({ days: 30 }), current = c.horses.filter((h) => !h.past), past = c.horses.filter((h) => h.past);
  return (
    <>
      <TzCookie current={c.tz} />
      <PageHeader title="Health and schedule" sub={`${current.length} ${current.length === 1 ? "horse" : "horses"}. Pick one to see shots, farrier, dental, feed and files.`} />
      {c.failed && c.horses.length === 0 ? (
        <ErrorState title="Your horses didn't load." body="It may be a weak signal. Pull down or reload the page to try again." />
      ) : c.horses.length === 0 ? (
        <EmptyState icon="horse" title="No horses yet" body="Add a horse, and its shots, farrier visits and feed live here." action={{ label: "Add a horse", href: "/horses" }} />
      ) : (
        <>
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {current.map((h) => (
            <li key={h.id}>
              <Link href={`/care/${h.id}`} className="flex h-full gap-3.5 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-[12px] border border-dashed border-line text-muted"><Icon name="horse" size={22} /></span>
                <span className="grid min-w-0 gap-0.5">
                  <span className="font-bold long-text">{c.names.get(h.id)}</span>
                  <span className="text-[15px] text-muted long-text">{[h.breed, h.color, h.foalYear].filter(Boolean).join(" · ") || "No details yet"}</span>
                  <HorseStatus next={c.items.find((o) => o.animalId === h.id) ?? null} today={c.today} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {past.length > 0 && (
          <section aria-labelledby="h-past" className="mt-8 grid gap-2">
            <h2 id="h-past">Past horses</h2>
            <p className="text-muted">Marked sold. Their records are still here.</p>
            <ul className="flex flex-wrap gap-x-5">{past.map((h) => <li key={h.id}><Link href={`/care/${h.id}`} className="inline-flex min-h-12 items-center font-semibold long-text">{c.names.get(h.id)}</Link></li>)}</ul>
          </section>
        )}
        </>
      )}
    </>
  );
}
