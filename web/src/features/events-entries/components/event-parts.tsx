import type { ReactNode } from "react";
import { horseLabel, checkPapers, PAPER_LABEL, type PaperRecord } from "@/lib/events-core";
import type { ClassRow, EventFull, MyHorse } from "@/lib/data/events";
import { liveNumbers, liveText } from "@core/policy/live";
import { eventMore, familyRiders, horseFacts, invitePeople } from "../data/event-more";
import { lastEntries } from "../data/last-entries";
import type { CartClass, CartHorse } from "../domain/entry-lines";
import { cardReady } from "../data/event-pay";
import { Fixes } from "./fixes";
import { HereNow } from "./here-now";
import { OutsideHere } from "./outside-here";
import { Questions } from "./questions";
import { Rides, type RideContact } from "./rides";
import { SourceFacts } from "./source-facts";
import { WhoGoing } from "./who-going";

type Papers = (PaperRecord & { animalId: string })[];

/** Horses for the entry form, each with what its papers are missing for this show's days. */
function cartHorses(horses: MyHorse[], papers: Papers, e: EventFull, facts: Awaited<ReturnType<typeof horseFacts>>): CartHorse[] {
  return horses.map((h) => ({
    id: h.id, label: horseLabel(h), registered: facts.get(h.id)?.registered ?? false, foalYear: facts.get(h.id)?.foalYear ?? null,
    papers: checkPapers(papers.filter((p) => p.animalId === h.id), e.starts_on, e.ends_on).filter((c) => c.state !== "valid")
      .map((c) => `${PAPER_LABEL[c.kind]} for ${h.barn_name || h.name}: ${c.state === "missing" ? "none on file" : "runs out before the show ends"}`),
  }));
}

/** Everything the newer parts of an event page need, read once. */
export async function eventBits(e: EventFull, classes: ClassRow[], horses: MyHorse[], papers: Papers, today: string) {
  const [more, people, last, here, facts, riders, enterWords] = await Promise.all([eventMore(e.id, today), invitePeople(e.id), lastEntries(e.id), liveNumbers(["events_here_meters"]),
    horseFacts(horses.map((h) => h.id)), familyRiders(), liveText("event_enter_words")]);
  const showYear = Number(e.starts_on.slice(0, "2027".length));
  const cart: CartClass[] = classes.filter((c) => c.status === "open").map((c) => {
    const r = more.rules.get(c.id), s = more.spots.get(c.id);
    return { id: c.id, name: c.name, feeCents: c.entry_fee_cents, team: r?.team_event ?? false, spotsLeft: s?.spots_left ?? null, offered: Boolean(s?.my_offer_until), minAge: r?.min_age ?? null, maxAge: r?.max_age ?? null, membership: r?.needs_membership ?? null, maxPerRider: c.max_horses_per_rider,
      registeredOnly: r?.registered_only ?? false, registry: r?.registry ?? null, minHorseAge: r?.min_horse_age ?? null, maxHorseAge: r?.max_horse_age ?? null, showYear };
  });
  return { more, people, last, today, classes: cart, horses: cartHorses(horses, papers, e, facts), riders, enterWords, canPay: more.on.pay && cardReady(), fee: { percent: more.numbers.event_card_fee_percent, cents: more.numbers.event_card_fee_cents }, hereMeters: here.events_here_meters };
}
export type EventBits = Awaited<ReturnType<typeof eventBits>>;

/** The parts of the page about the event itself. */
export function EventTop({ e, bits, entered }: { e: EventFull; bits: EventBits; entered: boolean }) {
  return (
    <>
      <HereNow event={e} meters={bits.hereMeters} entered={entered} today={bits.today} />
      <SourceFacts more={bits.more} name={e.name} now={new Date()} />
    </>
  );
}

/** The parts of the page about the people around the event, in reading order. */
export function EventPeople({ e, bits, tz, going, rideContact }: { e: EventFull; bits: EventBits; tz: string; going: boolean; rideContact: (ride: RideContact) => ReactNode }) {
  const { more } = bits;
  if (e.status === "draft") return null;
  return (
    <>
      <OutsideHere event={e} rows={more.outside} listed={Boolean(more.facts?.source_key)} horses={bits.horses} url={more.facts?.source_url} />
      <WhoGoing event={e} more={more} people={bits.people} iAmGoing={going} />
      <Rides event={e} rides={more.rides} contact={rideContact} />
      {more.on.questions && <Questions event={e} rows={more.questions} hasOffice={more.hasOffice} />}
      {more.on.edits && <Fixes event={e} rows={more.edits} tz={tz} />}
    </>
  );
}
