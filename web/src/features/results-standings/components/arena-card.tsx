import { Badge } from "@core/ui/badge";
import { arenaWords, type ArenaNow } from "../domain/arena-day";
import type { DayEvent, Stream, Update } from "../data/event-day-read";
import { Block } from "./frame";

// One event's arenas (R21): the producer's status with its time, each arena's now / on deck / next, live streams
// and announcer links, and the producer's newest updates. Shared by the event day board and arena status page.
const clock = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "");

export function ArenaCard({ event, arenas, streams, updates }: { event: DayEvent; arenas: ArenaNow[]; streams: Stream[]; updates: Update[] }) {
  const st = arenaWords(event.arena_status);
  return (
    <Block title={`${event.name}: arenas`}>
      {st ? <p><Badge tone={st.late ? "warn" : "ok"}>{st.words}</Badge> <span className="text-muted">as of {clock(event.arena_status_at)}</span>
        {event.arena_note ? <span> · {event.arena_note}</span> : null}</p> : null}
      {!arenas.length ? <p className="text-muted">The producer has not posted the program yet.</p> : (
        <ul className="grid gap-2 md:grid-cols-2">{arenas.map((a) => (
          <li key={a.arena} className="grid gap-1 rounded-[12px] border border-line p-3">
            <p className="font-semibold">{a.arena}</p>
            <p>Now: {a.now ? a.now.label : "Not started"}</p>
            <p>On deck: {a.onDeck ? `${a.onDeck.label} ${clock(a.onDeck.starts_at)}`.trim() : "Nothing after this"}</p>
            {a.next.length ? <p className="text-[14.5px] text-muted">Next: {a.next.map((n) => n.label).join(", ")}</p> : null}
          </li>
        ))}</ul>
      )}
      {streams.length ? (
        <p className="flex flex-wrap gap-3">{streams.map((s) => (
          <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center font-semibold underline">
            {s.title ?? (s.kind === "audio" ? "Announcer" : "Watch")}{s.is_live ? " (live)" : ""}</a>
        ))}</p>
      ) : null}
      {updates.length ? (
        <ul className="grid gap-1 text-[14.5px]">{updates.map((u) => <li key={u.id}><span className="text-muted">{clock(u.created_at)}</span> {arenaWords(u.kind)?.words ?? u.kind}{u.message ? `: ${u.message}` : ""}</li>)}</ul>
      ) : null}
    </Block>
  );
}
