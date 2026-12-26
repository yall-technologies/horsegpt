import Link from "next/link";
import { getTz } from "@core/config/tz";
import { when } from "@/lib/events-core";
import { readRows } from "../data/call";
import { linkClass } from "./section";

type Row = { kind: string; at: string; event_name: string; event_slug: string | null; detail: string | null };
const WORDS: Record<string, string> = { entered: "Entered", said_going: "Going to", said_maybe: "Might go to", said_not_going: "Not going to", asked: "Asked about", invited_by: "Was invited to", invited: "Invited someone to", wrote_down: "Entered elsewhere:" };

/** For a linked parent: what their child is entered in, going to and said about events. The database checks the link. */
export async function TeenEvents({ teen }: { teen: string }) {
  const [r, tz] = await Promise.all([readRows<Row>("guardian_teen_events", { p_teen: teen }), getTz()]);
  return (
    <section aria-labelledby="teen-events-h" className="grid gap-3">
      <h2 id="teen-events-h">Events</h2>
      {r.failed ? <p>Events can&apos;t be read right now.</p> : !r.rows.length ? <p className="text-muted">Nothing yet.</p> : (
        <ul className="grid gap-1">{r.rows.map((x, i) => (
          <li key={i} className="rounded-[12px] border border-line bg-card px-4 py-2.5"><p><strong>{WORDS[x.kind] ?? x.kind} </strong>{x.event_slug ? <Link href={`/events/${x.event_slug}`} className={linkClass}>{x.event_name}</Link> : x.event_name}</p>
            {x.detail && <p className="long-text">{x.detail}</p>}<p className="text-[14.5px] text-muted num">{when(x.at, tz)}</p></li>))}</ul>
      )}
    </section>
  );
}
