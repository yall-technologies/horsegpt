import { EventForm } from "@/components/events/event-form";
import { money } from "@/lib/events-core";
import { openClipAction } from "../actions/open-clip";
import { runClips } from "../data/clips";

/** A rider's own run videos, for one show or all of them. */
export async function RunClips({ eventId }: { eventId?: string }) {
  // Asked without the event on purpose: with it, someone who runs the office would see everyone's.
  const mine = (await runClips(null)).rows.filter((c) => !eventId || c.event_id === eventId);
  if (!mine.length) return null;
  return (
    <section aria-labelledby="my-clips-h" className="grid gap-2">
      <h3 id="my-clips-h">Your run videos</h3>
      <p className="text-[15px] text-muted">You leave HorseGPT to watch or buy it.</p>
      <ul className="grid gap-2">{mine.map((c) => (
        <li key={c.id} className="grid gap-1 rounded-[14px] border border-line bg-card p-4">
          <p className="long-text font-semibold">{c.class_name} · {c.horse_name}</p>
          <p className="long-text text-[15px] text-muted">Filmed by {c.partner ?? "the show"}{c.price_cents == null ? "" : ` · ${money(c.price_cents)} on their site`}</p>
          <EventForm action={openClipAction} hidden={{ id: c.id }} size="sm" variant="secondary" submit={<>Watch or buy<span className="sr-only">: {c.class_name} with {c.horse_name}</span></>} />
        </li>))}</ul>
    </section>
  );
}
