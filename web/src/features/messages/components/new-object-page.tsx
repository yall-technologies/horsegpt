import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { isUuid } from "../domain/is-uuid";
import { NEW_KINDS, type NewKind } from "../domain/chat-object";
import { liveLocationChoices } from "../services/live-location-choices";
import { NewLocationForm } from "./new-location-form";
import { findEvents } from "../services/find-events";
import { NewObjectForm } from "./new-object-form";

export const newObjectMetadata: Metadata = { title: "Send a poll, checklist or event" };
const TITLE: Record<NewKind, string> = { poll: "New poll", checklist: "New checklist", event: "Share an event", location: "Share location" };
const MIN_CHARS = 2;

// /messages/[id]/new/[kind]: make a poll or checklist, find an event to share, or share a location, then back to the
// conversation.
export async function NewObjectPage({ params, searchParams }: {
  params: Promise<{ id: string; kind: string }>; searchParams: Promise<{ q?: string; event?: string }>;
}) {
  const { id, kind } = await params;
  const sp = await searchParams;
  const k = NEW_KINDS.find((x) => x === kind);
  const back = <Link href={`/messages/${isUuid(id) ? id : ""}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Back to the conversation</Link>;
  if (!isUuid(id) || !k) return <div className="mx-auto max-w-[760px]">{back}</div>;
  const q = (sp.q ?? "").trim();
  const hits = k === "event" && q.length >= MIN_CHARS ? await findEvents(q) : null;
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <div>{back}</div>
      <h1 className="text-[24px]">{TITLE[k]}</h1>
      {k === "location" ? <NewLocationForm threadId={id} choices={await liveLocationChoices()} />
        : k !== "event" ? <NewObjectForm threadId={id} kind={k} />
        : isUuid(sp.event ?? "") ? <NewObjectForm threadId={id} kind="event" eventId={sp.event} />
        : (
          <>
            <form role="search" className="flex gap-2">
              <label htmlFor="ev-q" className="sr-only">Event name</label>
              <input id="ev-q" name="q" defaultValue={q} placeholder="Event name" className="input min-h-12 flex-1" />
              <button type="submit" className="btn btn-primary min-h-12"><Icon name="search" size={18} />Find</button>
            </form>
            {hits && (hits.rows.length === 0 ? <EmptyState icon="calendar" title="No upcoming events found" body={`Nothing matches "${q}".`} /> : (
              <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
                {hits.rows.map((e) => (
                  <li key={e.id}>
                    <Link href={`/messages/${id}/new/event?event=${e.id}`} className="grid min-h-12 gap-0.5 p-3 no-underline">
                      <span className="font-semibold text-ink">{e.name}</span>
                      <span className="text-[14px] text-muted">{[e.starts_on, [e.city, e.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
          </>
        )}
    </div>
  );
}
