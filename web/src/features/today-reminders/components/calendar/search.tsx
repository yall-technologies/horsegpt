import Link from "next/link";
import { TextInput } from "@/components/care/fields";
import { shortDate, ymdIn } from "@/lib/care-dates";
import { Button } from "@core/ui/button";
import { ErrorState } from "@core/ui";
import { AreaTag } from "@/components/care/area-icon";
import { areaOf } from "../../data/calendar-types";
import { searchItems, type Found } from "../../data/calendar-search";
import { itemHref } from "../../domain/item-href";

const QUERY_LIMIT = 80;
const STATE: Record<string, string> = { done: "done", skipped: "skipped" };

export function SearchBox({ q }: { q: string }) {
  return (
    <form action="/calendar" role="search" className="flex min-w-0 flex-1 basis-72 gap-2">
      <TextInput type="search" name="q" defaultValue={q} maxLength={QUERY_LIMIT} aria-label="Search your dates" placeholder="Search every date, past and coming" className="min-w-0 flex-1" />
      <Button type="submit" icon="search">Search</Button>
    </form>
  );
}

const Row = ({ f, tz, today }: { f: Found; tz: string; today: string }) => (
  <li className="grid gap-1 border-b border-line px-4 py-3 last:border-b-0">
    <AreaTag area={areaOf(f.area)} className="justify-self-start" />
    <Link href={itemHref(f.id)} className="font-semibold long-text">{f.title}</Link>
    <p className="text-[15px] text-muted">{f.repeats ? "Repeats, from " : ""}{shortDate(ymdIn(f.startsAt, tz), today)}{STATE[f.status] ? ` · ${STATE[f.status]}` : ""}</p>
  </li>
);

/** Every date whose name or notes hold the words, newest first, past ones too. */
export async function SearchResults({ q, tz, today }: { q: string; tz: string; today: string }) {
  const { rows, failed } = await searchItems(q);
  if (failed) return <ErrorState title="The search didn't finish." body={<>It may be a weak signal. <Link href={`/calendar?q=${encodeURIComponent(q)}`}>Try again</Link>.</>} />;
  return (
    <section aria-labelledby="h-found" className="grid gap-3">
      <h2 id="h-found">{rows.length ? `Dates with "${q}"` : `No date has "${q}" in it`}</h2>
      {rows.length > 0 && <ul className="overflow-hidden rounded-[16px] border border-line bg-card">{rows.map((f) => <Row key={f.id} f={f} tz={tz} today={today} />)}</ul>}
      <p><Link href="/calendar">Back to the calendar</Link></p>
    </section>
  );
}
