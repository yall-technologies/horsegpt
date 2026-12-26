import { EventForm } from "@/components/events/event-form";
import { when } from "@/lib/events-core";
import { joinWaitAction } from "../actions/join-wait";
import { leaveWaitAction } from "../actions/leave-wait";
import type { Spot } from "../data/event-more";
import type { CartHorse } from "../domain/entry-lines";
import { HorseFields } from "./horse-fields";

export function WaitingList({ slug, spots, names, horses, rider, tz }: { slug: string; spots: Spot[]; names: Map<string, string>; horses: CartHorse[]; rider: string; tz: string }) {
  const full = spots.filter((s) => s.spots_left <= 0 || s.my_wait_id);
  if (!full.length) return null;
  return (
    <div className="grid gap-2">
      <h3>Full classes</h3>
      <ul className="grid gap-2">
        {full.map((s) => (
          <li key={s.class_id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
            <p className="font-semibold">{names.get(s.class_id)}</p>
            {s.my_offer_until ? <p role="status" className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2"><strong>A spot is yours until {when(s.my_offer_until, tz)}.</strong> Send your entry above to take it.</p>
              : s.my_wait_id ? <p>You&apos;re number {s.my_place} in line{s.my_horse ? ` with ${s.my_horse}` : ""}.</p>
              : <p className="text-[15px] text-muted">All {s.entry_limit} spots are taken. {s.waiting} waiting.</p>}
            {s.my_wait_id ? <EventForm action={leaveWaitAction} hidden={{ slug, id: s.my_wait_id }} inline size="sm" variant="ghost" submit={<>Leave the list<span className="sr-only"> for {names.get(s.class_id)}</span></>} /> : (
              <details><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal-dark underline underline-offset-4">Join the waiting list<span className="sr-only"> for {names.get(s.class_id)}</span></summary>
                <EventForm action={joinWaitAction} hidden={{ slug, class: s.class_id }} submit="Join the list" variant="secondary" className="mt-2"><div className="grid gap-3 md:grid-cols-3"><HorseFields id={`w-${s.class_id}`} horses={horses} rider={rider} /></div></EventForm></details>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
