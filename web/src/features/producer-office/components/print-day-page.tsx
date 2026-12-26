import type { Metadata } from "next";
import { eventClasses, eventSchedule, eventSponsors, eventStaff } from "@/lib/data/producer";
import { STAFF_ROLES, eventDates, label, money, whenIn } from "@/lib/producer-core";
import { classPurseLine, officeForPrint } from "../data/print-read";
import { PrintShell, PrintTable } from "./print-shell";

export const printDayMetadata: Metadata = { title: "Day sheet" };
const UNREAD = "This part couldn't be read. Print again in a minute.";

export async function PrintDayPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { event: e, tz } = await officeForPrint((await params).eventId);
  const [classes, schedule, sponsors, staff] = await Promise.all([eventClasses(e.id), eventSchedule(e.id), eventSponsors(e.id), eventStaff(e.id)]);
  const purses = await Promise.all(classes.rows.map((c) => classPurseLine(c.id)));
  return (
    <PrintShell back={`/producer/events/${e.id}`}>
      <header>
        <h1>{e.name}: day sheet</h1>
        <p>{[eventDates(e.starts_on, e.ends_on), e.venue, e.city, e.state].filter(Boolean).join(" · ")}</p>
      </header>
      <h2>Classes</h2>
      {classes.state !== "ok" ? <p>{UNREAD}</p> : !classes.rows.length ? <p>No classes yet.</p> : (
        <PrintTable caption="Classes" head={["Class", "Starts", "Entries", "Purse"]}>
          {classes.rows.map((c, i) => (
            <tr key={c.id}><td>{c.name}</td><td>{c.starts_at ? whenIn(c.starts_at, tz) : ""}</td><td>{purses[i]?.entries ?? ""}</td><td>{purses[i] ? money(purses[i].purse) : ""}</td></tr>
          ))}
        </PrintTable>
      )}
      <h2>Schedule and arena</h2>
      {schedule.state !== "ok" ? <p>{UNREAD}</p> : !schedule.rows.length ? <p>No schedule yet.</p> : (
        <PrintTable caption="Schedule" head={["Time", "What", "Arena"]}>
          {schedule.rows.map((s) => <tr key={s.id}><td>{whenIn(s.starts_at, tz)}</td><td>{s.label}</td><td>{s.arena ?? ""}</td></tr>)}
        </PrintTable>
      )}
      <h2>Staff</h2>
      {staff.state !== "ok" ? <p>{UNREAD}</p> : !staff.rows.length ? <p>No staff added.</p> : (
        <ul>{staff.rows.map((s) => <li key={`${s.user_id}-${s.role}`}>{s.name}: {label(STAFF_ROLES, s.role)}</li>)}</ul>
      )}
      <h2>Sponsors</h2>
      {sponsors.state !== "ok" ? <p>{UNREAD}</p> : !sponsors.rows.length ? <p>No sponsors added.</p> : (
        <ul>{sponsors.rows.map((s) => <li key={s.id}>{s.name}{s.thanks_text ? `: ${s.thanks_text}` : ""}</li>)}</ul>
      )}
    </PrintShell>
  );
}
