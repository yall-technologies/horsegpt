import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { resultsRules } from "../data/rules";
import { eventsDay, myDay } from "../data/event-day-read";
import { paceSeconds, programByArena, waitToMyRun } from "../domain/arena-day";
import { ArenaCard } from "../components/arena-card";
import { AutoRefresh } from "../components/auto-refresh";
import { Block, Frame, Line } from "../components/frame";
import { NearMe } from "../components/near-me";
import { day } from "../components/format";
import { LIST, TIME } from "../config/limits";
import { track } from "../data/telemetry";

export const eventDayMetadata: Metadata = { title: "Today" };

// W34 (R20) event day board: my entries at events running today with draw position, riders out and the wait to
// my run at the pace so far, my results so far, each event's arenas, streams and updates, directions and weather.
export async function EventDayPage() {
  track("event_day_opens");
  const rules = await resultsRules();
  const off = !rules.on("results_event_day");
  const today = new Date().toISOString().slice(0, "yyyy-mm-dd".length);
  const mine = off ? null : await myDay(today, rules.setting("results_live_board_rows") ?? 0);
  const ids = [...new Set((mine?.entries ?? []).map((e) => e.event_id))];
  const ev = off ? null : await eventsDay(ids, rules.setting("results_event_updates_rows") ?? 0);
  const sample = rules.setting("results_run_pace_sample") ?? 0;
  const nowIso = new Date().toISOString();
  return (
    <Frame title="Today" tab="today" off={off} sub="Your runs today: where you are in the draw, how long until you run, and what each arena is doing.">
      {mine && !mine.ok ? <ErrorState title="Part of today didn't load" body="Your results still show. Pull down or try again." /> : null}
      <AutoRefresh seconds={rules.setting("results_live_refresh_seconds") ?? 0} />
      {rules.on("results_where_to_enter") ? <p><a href="/results/plan" className="inline-flex min-h-12 items-center font-semibold underline">Where to enter next</a></p> : null}
      {rules.on("results_near_me") && ev?.events.length ? <NearMe events={ev.events} miles={rules.setting("results_near_me_miles") ?? 0} /> : null}
      {!mine?.entries.length ? (
        <EmptyState icon="calendar" title="No runs today" body={mine?.upcoming.length ? `Next: ${mine.upcoming.slice(0, LIST.upcomingShown).map((e) => `${e.event_name} on ${day(e.starts_on)}`).join(", ")}.` : "Enter an event and your day shows here."}
          action={{ label: "Find events", href: "/events" }} />
      ) : (
        <Block title="My runs today" n={mine.entries.length}>
          <ul className="divide-y divide-line">{mine.entries.map((e) => {
            const posted = mine.posted.filter((p) => p.class_id === e.class_id);
            const myResult = posted.find((p) => p.entry_id === e.entry_id);
            const wait = waitToMyRun(e.draw_position, posted.length, paceSeconds(posted.map((p) => p.created_at), sample));
            return (
              <Line key={e.entry_id}>
                <span className="min-w-0 flex-1"><span className="font-semibold">{e.class_name ?? "Class"} · {e.horse_name ?? "Horse"}</span>
                  <span className="block text-[14.5px] text-muted">{e.event_name}{e.back_number ? ` · #${e.back_number}` : ""}{e.draw_position ? ` · draw ${e.draw_position}` : " · draw not posted"}</span></span>
                {myResult ? <span className="num font-semibold">{myResult.place ? `Place ${myResult.place}` : "Ran"} {myResult.time_text ?? ""}</span>
                  : wait ? <span className="num">{posted.length} out · {wait.ahead} ahead{wait.seconds != null ? ` · about ${Math.ceil(wait.seconds / TIME.secondsPerMinute)} min` : ""}</span> : null}
                <Link href={`/results/live/${e.event_id}`} className="inline-flex min-h-12 items-center font-semibold underline">Live board</Link>
              </Line>
            );
          })}</ul>
        </Block>
      )}
      {(ev?.events ?? []).map((e) => (
        <div key={e.id} className="grid gap-2">
          {rules.on("results_arena_status") ? (
            <ArenaCard event={e} arenas={programByArena(ev!.program.filter((p) => p.event_id === e.id), nowIso, rules.setting("results_program_next") ?? 0)}
              streams={ev!.streams.filter((s) => s.event_id === e.id)} updates={ev!.updates.filter((u) => u.event_id === e.id)} />
          ) : null}
          <p className="flex flex-wrap gap-4">
            <a className="inline-flex min-h-12 items-center underline" target="_blank" rel="noopener noreferrer"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([e.venue, e.city, e.state].filter(Boolean).join(", "))}`}>Directions to {e.venue ?? e.name}</a>
            {e.lat != null && e.lng != null ? <a className="inline-flex min-h-12 items-center underline" target="_blank" rel="noopener noreferrer"
              href={`https://forecast.weather.gov/MapClick.php?lat=${e.lat}&lon=${e.lng}`}>Weather there</a> : null}
          </p>
        </div>
      ))}
    </Frame>
  );
}
