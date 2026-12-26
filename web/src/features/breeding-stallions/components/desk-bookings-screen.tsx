import Link from "next/link";
import { Field, Select } from "@/components/care/fields";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { Button } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { DESK_START } from "../config/limits";
import { appSettings } from "@/lib/breeding/settings";
import { loadBookings } from "../services/load-bookings";
import { loadMyStallions } from "../services/load-my-stallions";
import { DeskBooking } from "./desk-booking";

const STATES = [["accepted", "Accepted"], ["waitlisted", "On the waiting list"], ["declined", "Turned down"], ["withdrawn", "Taken back"]] as const;

/** Every request to the stallions I work for: waiting ones first, then the answered ones by season. */
export async function DeskBookingsScreen({ stallion, state }: { stallion?: string; state?: string }) {
  const [mine, all, settings, tz] = await Promise.all([loadMyStallions(), loadBookings(), appSettings(), getTz()]);
  const picked = mine.rows.find((s) => s.id === stallion)?.id ?? "";
  const rows = all.rows.filter((b) => !picked || b.stallion_animal_id === picked);
  const waiting = rows.filter((b) => b.state === "waiting");
  const answered = rows.filter((b) => b.state !== "waiting" && (!state || b.state === state));
  const seasons = [...new Set(answered.map((b) => b.season_year))].sort((a, b) => b - a);
  const shared = { now: new Date(), tz, today: todayIn(tz), replyHours: settings.number("booking_reply_hours", DESK_START.replyHours) };

  return (
    <div className="mx-auto grid max-w-[900px] grid-cols-[minmax(0,1fr)] gap-6">
      <p><Link href="/breeding" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Breeding</Link></p>
      <PageHeader title="Booking requests" sub="Mares asked for your stallions." />
      {all.state === "error" || mine.state === "error" ? <ErrorState title="Requests can't be read right now" body="Nothing is lost. Try again in a minute." />
        : !mine.rows.length ? <EmptyState icon="horse" title="No stallions yet" body="Add your stallion, then turn on bookings from his page." action={{ label: "Add a horse", href: "/horses/new" }} />
          : !all.rows.length ? <EmptyState icon="heart" title="No requests yet" body="Requests show here when members ask for your stallion. Check that he is taking bookings." action={{ label: "Open his page", href: `/breeding/stallion/${mine.rows[0]?.id}` }} />
            : (
              <>
                <form method="get" className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
                  <Field label="Stallion" htmlFor="f-stallion"><Select id="f-stallion" name="stallion" defaultValue={picked}>
                    <option value="">All my stallions</option>{mine.rows.map((s) => <option key={s.id} value={s.id}>{s.barn_name || s.name}</option>)}</Select></Field>
                  <Field label="Answered ones to show" htmlFor="f-state"><Select id="f-state" name="state" defaultValue={state ?? ""}>
                    <option value="">All answers</option>{STATES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
                  <Button type="submit">Show</Button>
                </form>
                <section aria-labelledby="wait-h" className="grid gap-3">
                  <h2 id="wait-h">Waiting for your answer ({waiting.length})</h2>
                  {waiting.length ? <ul className="grid gap-3">{waiting.map((b) => <DeskBooking key={b.id} b={b} {...shared} />)}</ul> : <p className="text-muted">Nothing is waiting.</p>}
                </section>
                {!answered.length && <p className="text-muted">No answered requests match.</p>}
                {seasons.map((year) => (
                  <section key={year} aria-labelledby={`season-${year}`} className="grid gap-3">
                    <h2 id={`season-${year}`}>Answered, {year} season</h2>
                    <ul className="grid gap-3">{answered.filter((b) => b.season_year === year).map((b) => <DeskBooking key={b.id} b={b} {...shared} />)}</ul>
                  </section>
                ))}
              </>
            )}
    </div>
  );
}
