import { liveNumbers } from "@core/policy/live";
import { ButtonLink, EmptyState } from "@core/ui";
import { addDays, dayShort, isYmd, startOfWeek, timeIn, ymdIn, zonedToUtc } from "@/lib/care-dates";
import { barnView, type Asked, type BarnView } from "../data/barn";
import { ask } from "../data/call";
import { optionsFor } from "../data/options";
import { dayWords, dots } from "../domain/say";
import { BarnFrame } from "./barn-frame";
import { FormButton } from "./form-button";
import { Part, Row, Rows } from "./panel";
import { DropRowButton } from "./tap-button";

type Booking = { id: string; place_id: string; starts_at: string; ends_at: string; note: string | null; who: string; mine: boolean };
const WEEK = 7;
const HOUR = 3_600_000;
const MINUTE = 60_000;

async function Body({ view, barn, week }: { view: BarnView; barn: string; week: string }) {
  const { tz, today } = view;
  const [options, list, { barn_booking_minutes }] = await Promise.all([optionsFor(barn, ["bookable"]), ask<Booking>("barn_bookings_on", { p_barn: barn, p_from: zonedToUtc(week, "00:00", tz), p_to: zonedToUtc(addDays(week, WEEK), "00:00", tz) }), liveNumbers(["barn_booking_minutes"])]);
  if (!options.bookable.length) return <EmptyState icon="calendar" title="Nothing here can be booked yet" body={view.can.edit ? "Open your arena or wash rack under Stalls and pastures and tick that people can book it." : "The barn hasn't opened anything for booking yet."} action={view.can.edit ? { label: "Stalls and pastures", href: "/barn/places" } : undefined} />;
  const first = Math.ceil(new Date().getTime() / HOUR) * HOUR;
  const days = Array.from({ length: WEEK }, (_, i) => addDays(week, i)).filter((d) => list.rows.some((b) => ymdIn(b.starts_at, tz) === d));
  const where = (id: string) => options.bookable.find((o) => o.value === id)?.label ?? "An area";
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <FormButton form="booking" barn={barn} options={options} values={{ starts: new Date(first).toISOString(), ends: new Date(first + barn_booking_minutes * MINUTE).toISOString() }} label="Book a time" variant="primary" size="md" icon="plus" className="max-md:w-full" />
        <ButtonLink href={`/barn/bookings?week=${addDays(week, -WEEK)}`} size="sm">Week before</ButtonLink><ButtonLink href={`/barn/bookings?week=${addDays(week, WEEK)}`} size="sm">Next week</ButtonLink>
      </div>
      <p className="font-semibold">Week of {dayShort(week)}</p>
      {days.length ? days.map((d) => (
        <Part key={d} title={dayWords(d, today)}>
          <Rows label={dayWords(d, today)}>
            {list.rows.filter((b) => ymdIn(b.starts_at, tz) === d).map((b) => <Row key={b.id} title={`${where(b.place_id)}, ${timeIn(b.starts_at, tz)} to ${timeIn(b.ends_at, tz)}`} more={dots(b.mine ? "You" : b.who, b.note)} side={(b.mine || view.can.edit) && <DropRowButton kind="booking" id={b.id} label="Cancel" ask="Tap again to cancel" variant="ghost" aria={`Cancel ${where(b.place_id)} at ${timeIn(b.starts_at, tz)}`} />} />)}
          </Rows>
        </Part>
      )) : <EmptyState icon="calendar" title="Nothing booked this week" body="Everybody at the barn sees who has the arena and when." />}
    </div>
  );
}

export async function BookingsPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return <BarnFrame view={view} screen="bookings">{view.barn && <Body view={view} barn={view.barn.barn_id} week={isYmd(view.sp.week) ? startOfWeek(view.sp.week) : view.today} />}</BarnFrame>;
}
