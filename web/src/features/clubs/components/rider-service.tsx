import { Fold, Part } from "@core/desk/bits";
import { liveNumbers } from "@core/policy/live";
import { serviceEntries } from "../data/books";
import type { Rider } from "../data/roster";
import { hoursText } from "../domain/format";
import { EntryForm } from "./entry-form";
import { EntryList } from "./entry-list";

/** One rider's service hours against the season's goal. Hours count once a leader says yes. */
export async function RiderService({ r, level = "service" }: { r: Rider; level?: string }) {
  const [{ rows, state }, { club_service_goal_hours: goal }] = await Promise.all([serviceEntries({ rider: r.id }), liveNumbers(["club_service_goal_hours"])]);
  return (
    <Part id={level} title={level === "service" ? "Service hours" : r.name}>
      <p>{hoursText(Number(r.service_minutes))} counted this season{goal > 0 ? `. The goal is ${goal === 1 ? "1 hour" : `${goal} hours`}` : ""}.</p>
      {state === "error" ? <p role="alert" className="error-box">Service hours didn&rsquo;t load. Reload the page to try again.</p>
        : rows.length === 0 ? <p className="text-muted">Nothing written down yet.</p>
        : <EntryList label="Service entries" entries={rows} canDrop={r.mine} />}
      {r.mine && <Fold title="Add service hours"><EntryForm rider={r.id} /></Fold>}
    </Part>
  );
}
