import "server-only";
import { eventForOffice } from "@/lib/data/producer";
import { CSV_LISTS } from "./csv-build";
import { csvReply } from "./csv-reply";
import { plainReply } from "./plain-reply";

/** One office list of an event as a spreadsheet file, for the people who run the event. */
export async function eventCsvGet(_: Request, { params }: { params: Promise<{ id: string; list: string }> }) {
  const { id, list } = await params;
  const a = await eventForOffice(id);
  if (a === "error") return plainReply("Try again in a minute.", 503);
  if (!a?.canRun) return plainReply("Only this event's owner or office staff can download this.", 403);
  const build = CSV_LISTS.get(list);
  if (!build) return plainReply("That list wasn't found.", 404);
  const body = await build(id, a.event.timezone ?? "");
  return body === null ? plainReply("Try again in a minute.", 503) : csvReply(body, `${a.event.slug}-${list}.csv`);
}
