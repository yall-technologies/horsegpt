import type { Metadata } from "next";
import { Field as Box, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { MoreBox } from "@core/ui/more-box";
import { saveDate } from "../actions/save-date";
import { saveRide } from "../actions/save-ride";
import { DATE_KIND, FIELD, REPEATS } from "../config/limits";
import { answersFor } from "../services/answers-for";
import type { House } from "../services/load-house";
import { loadDates } from "../services/load-dates";
import { NotLoaded, PickPerson } from "./bits";
import { DateRow, DriveRow, RideRow } from "./date-rows";
import { HouseShell, type HomeProps } from "./house-shell";

export const datesMetadata: Metadata = { title: "Dates and rides" };

const DateForm = ({ h }: { h: House }) => (
  <ActionForm action={saveDate} submit="Add the date" hidden={{ place_id: h.here.id }} className="gap-4">
    <div className="grid gap-4 sm:grid-cols-2">
      <Box label="Kind" htmlFor="date-kind" hint="Children in the household can't see bills."><Select id="date-kind" name="kind">{Object.entries(DATE_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
      <Box label="What it is" htmlFor="date-title"><TextInput id="date-title" name="title" maxLength={FIELD.body} /></Box>
      <Box label="Day" htmlFor="date-on" hint="For a birthday, the day they were born is fine."><TextInput id="date-on" type="date" name="due_on" required /></Box>
      <Box label="How often" htmlFor="date-repeats"><Select id="date-repeats" name="repeats" defaultValue="year">{Object.entries(REPEATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Box>
      <Box label="How much" htmlFor="date-amount" hint="For a bill or a repair."><TextInput id="date-amount" name="amount" inputMode="decimal" /></Box>
      <PickPerson id="date-who" name="person_id" label="Who it's for" none="Everyone" people={h.people} />
    </div>
    <Box label="Notes" htmlFor="date-notes"><TextArea id="date-notes" name="notes" maxLength={FIELD.note} /></Box>
  </ActionForm>
);
const RideForm = ({ h, may }: { h: House; may: Set<string> }) => (
  <ActionForm action={saveRide} submit="Add the ride" hidden={{ place_id: h.here.id }} className="gap-4">
    <p>The driver is told the day and who it&apos;s for. Only the rider and whoever answers for them see the place and the time.</p>
    <div className="grid gap-4 sm:grid-cols-2">
      <PickPerson id="ride-who" name="rider_id" label="Who needs the ride" none="Pick someone" people={h.people.filter((p) => may.has(p.id))} />
      <PickPerson id="ride-driver" name="driver_id" label="Who's driving" none="Not picked yet" people={h.people.filter((p) => p.role === "adult")} />
      <Box label="What it's for" htmlFor="ride-title"><TextInput id="ride-title" name="title" required maxLength={FIELD.title} /></Box>
      <Box label="Day" htmlFor="ride-on"><TextInput id="ride-on" type="date" name="on_date" required defaultValue={h.today} /></Box>
      <Box label="Pick up time" htmlFor="ride-time"><TextInput id="ride-time" name="pick_up_time" maxLength={FIELD.time} /></Box>
      <Box label="Pick up place" htmlFor="ride-from"><TextInput id="ride-from" name="pick_up_place" maxLength={FIELD.place} /></Box>
      <Box label="Drop off place" htmlFor="ride-to"><TextInput id="ride-to" name="drop_off_place" maxLength={FIELD.place} /></Box>
    </div>
    <Box label="Notes" htmlFor="ride-notes"><TextArea id="ride-notes" name="notes" maxLength={FIELD.ride} /></Box>
  </ActionForm>
);
async function Dates({ h }: { h: House }) {
  const [d, may] = await Promise.all([loadDates(h, false), answersFor(h)]);
  return (
    <>
      {d.failed && <NotLoaded />}
      <section className="grid gap-3" aria-labelledby="rides"><h2 id="rides">Rides and pickups</h2>
        {h.adult && <MoreBox title="Add a ride"><RideForm h={h} may={may} /></MoreBox>}
        {d.rides.length + d.drives.length === 0 ? <p className="text-muted">No rides coming up.</p> : <ul className="grid gap-3">{d.rides.map((r) => <RideRow key={r.id} r={r} h={h} may={may.has(r.rider_id)} />)}{d.drives.map((x) => <DriveRow key={x.ride_id} d={x} h={h} />)}</ul>}</section>
      <section className="grid gap-3" aria-labelledby="dates"><h2 id="dates">{h.adult ? "Dates and bills" : "Dates"}</h2>
        {h.adult && <MoreBox title="Add a date or a bill"><DateForm h={h} /></MoreBox>}
        {d.dates.length === 0 ? <p className="text-muted">Nothing here yet. Birthdays, bills and repairs fit here.</p> : <ul className="grid gap-3">{d.dates.map((x) => <DateRow key={x.id} d={x} h={h} full />)}</ul>}</section>
    </>
  );
}
export const DatesPage = ({ searchParams }: HomeProps) => <HouseShell searchParams={searchParams} tab="dates">{async (h) => <Dates h={h} />}</HouseShell>;
