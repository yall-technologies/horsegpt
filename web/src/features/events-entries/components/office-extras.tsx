import { eventClasses } from "@/lib/data/producer";
import { ClipsCard } from "./clips-card";
import { OfficeOwed } from "./office-owed";
import { OfficeRequests } from "./office-requests";
import { TimerCard } from "./timer-card";

/** What this app adds to the show office, each on the tab where the office looks for it. */
export async function OfficeExtras({ tab, eventId }: { tab: string; eventId: string }) {
  if (tab === "entries") return <OfficeRequests eventId={eventId} />;
  if (tab === "money") return <OfficeOwed eventId={eventId} />;
  if (tab !== "scoring") return null;
  const classes = (await eventClasses(eventId)).rows.map((c) => ({ id: c.id, name: c.name }));
  return <div className="grid gap-7"><TimerCard eventId={eventId} classes={classes} /><ClipsCard eventId={eventId} classes={classes} /></div>;
}
