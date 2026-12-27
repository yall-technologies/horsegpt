import type { Metadata } from "next";
import Link from "next/link";
import { longDate } from "@/lib/care-dates";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { inBook } from "@features/money";
import { pickBook } from "@features/money/server";
import { loadHours } from "../services/load-hours";
import { hoursWords, Name } from "./bits";
import { HourLine } from "./hours-list";
import { OkForm } from "./ok-form";
import { CrewSwitch, NoPay, PartFailed, Shell } from "./shell";

export const hoursMetadata: Metadata = { title: "Time cards" };
type Props = { searchParams: Promise<{ book?: string; through?: string }> };
const linkClass = "inline-flex min-h-12 items-center font-semibold underline";

async function Body({ searchParams }: Props) {
  const sp = await searchParams, place = await pickBook(sp.book), { book } = place;
  const frame = (children: React.ReactNode) => <Shell title="Time cards" sub="Hours from the barn clock. Say yes to them and they're ready to pay." tab="hours" path="/crew/hours" place={place}>{children}</Shell>;
  if (!book.canChange) return frame(<NoPay />);
  if (!book.barnId) return frame(<EmptyState icon="clock" title="The clock belongs to a barn" body="People on a barn's team clock in and out there. Pick a barn above if you have one. For your own crew, type the hours in on their page in Money."><Link href="/money/crew" className={linkClass}>Type hours in</Link></EmptyState>);
  const d = await loadHours(book, sp.through), at = (through: string) => inBook(`/crew/hours?through=${through}`, book);
  const waiting = d.people.some(([, rows]) => rows.some((h) => h.crew_id && h.by_hour && h.clock_out && h.ok_hours === null));
  return frame(<>
    {d.failed && <PartFailed />}
    <div className="grid gap-1">
      <h2>{longDate(d.first)} to {longDate(d.last)}</h2>
      <div className="flex flex-wrap gap-x-5"><Link href={at(d.before)} className={linkClass}>Earlier days</Link>{d.after && <Link href={at(d.after)} className={linkClass}>Later days</Link>}</div>
    </div>
    {!d.failed && d.people.length === 0 && <EmptyState icon="clock" title="Nobody clocked in on these days" body="Your team clocks in and out on the barn's team page."><Link href="/barn/team" className={linkClass}>Open the team page</Link></EmptyState>}
    {d.people.map(([key, rows]) => {
      const first = rows[0];
      return (
        <Card key={key} className="grid gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="min-w-0"><Name>{first?.name}</Name></h3><p className="text-[15px] text-muted">{hoursWords(rows.reduce((n, h) => n + Number(h.ok_hours ?? h.hours ?? 0), 0))}</p></div>
          {!first?.crew_id && <p>They aren&apos;t on your crew list yet, so their hours can&apos;t be paid. <Link href={inBook("/crew", book)} className={linkClass}>Add them to your crew</Link></p>}
          {first?.crew_id && !first.by_hour && <p>They aren&apos;t paid by the hour. Type their days or jobs in on <Link href={inBook(`/money/crew/${first.crew_id}`, book)} className={linkClass}>their page in Money</Link>.</p>}
          <ul className="grid gap-3">{rows.map((h) => <HourLine key={h.entry_id} h={h} tz={d.tz} />)}</ul>
        </Card>
      );
    })}
    {(waiting || d.people.length > 0) && <OkForm />}
    {d.people.length > 0 && !waiting && <p className="text-muted">No hours on these days need your yes.</p>}
  </>);
}
export const HoursPage = (props: Props) => <CrewSwitch>{() => <Body {...props} />}</CrewSwitch>;
