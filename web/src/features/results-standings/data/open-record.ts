import "server-only";
import { day, eventHref, historyHref } from "@/components/results/format";
import { allResultsFor } from "@/lib/data/event-pages";
import { eventPlacings, getEvent, isKind, isSrc } from "@/lib/data/results-read";
import type { RecordLine } from "../domain/lines";

type Row = RecordLine & { title: string | null; sub: string; href: string | null };
export type OpenRecord = { title: string; sub: string; rows: Row[] };

/** One horse's, rider's or show's published lines with a name for the top. Null when we hold nothing under that address. */
export async function openRecord(what: string, src: string, ref: string): Promise<OpenRecord | "error" | null> {
  if (!isSrc(src)) return null;
  if (isKind(what)) {
    const got = await allResultsFor(what, src, ref);
    if (!got.ok) return "error";
    const name = what === "horse" ? got.data.find((l) => l.horse)?.horse : got.data.find((l) => l.rider)?.rider;
    if (!name) return null;
    return { title: name, sub: what === "horse" ? "Horse" : "Rider", rows: got.data.map((l) => ({ ...l, title: l.event_name, href: l.event_src && l.event_ref ? eventHref(l.event_src, l.event_ref) : null,
      sub: [day(l.event_date), l.class_name, what === "horse" ? l.rider : l.horse].filter(Boolean).join(" · ") })) };
  }
  if (what !== "event") return null;
  const [head, lines] = await Promise.all([getEvent(src, ref), eventPlacings(src, ref)]);
  if (!head.ok || !lines.ok) return "error";
  if (!head.data) return null;
  const e = head.data;
  return { title: e.name ?? "Event", sub: [day(e.start_date), e.venue, [e.city, e.state].filter(Boolean).join(", ")].filter(Boolean).join(" · "),
    rows: lines.data.map((l) => ({ ...l, event_name: e.name, event_src: src, event_ref: ref, event_date: e.start_date, city: e.city, state: e.state, discipline: e.discipline, source_label: null, title: l.rider ?? l.horse, href: l.rider_ref ? historyHref("rider", src, l.rider_ref) : null, sub: [l.rider ? l.horse : null, l.class_name].filter(Boolean).join(" · ") })) };
}
