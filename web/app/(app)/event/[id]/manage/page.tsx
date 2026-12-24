import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActForm } from "@/components/events-extra/act-form";
import { MapEditor } from "@/components/events-extra/map-editor";
import { StreamCard } from "@/components/events-extra/stream-card";
import { eventClasses, eventStreams, getEvent, producerStatus, visitBundle, type EventRow } from "@/lib/data/events-extra";
import { getTz } from "@core/config/tz";
import { addStreamAction, applyProducerAction, deleteStreamAction, mapImageAction, publishEventAction, streamLiveAction, updateEventAction } from "../../actions";
import { TicketsTab } from "./_tabs/tickets";
import { TimingTab } from "./_tabs/timing";
import { EventFields } from "../../new/event-fields";

export const metadata: Metadata = { title: "Manage event" };

const TABS = ["details", "tickets", "map", "video", "timing"] as const;
type Tab = (typeof TABS)[number];

// Producer tools for one event: details and publishing, tickets and visitor info, venue map, video links, timing files.
export default async function ManageEventPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; made?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "details";
  const r = await getEvent(id);
  if (r.state === "missing") return <><PageHeader title="Manage event" /><EmptyState icon="flag" title="Events aren't switched on yet" body="Nothing is lost. Check back soon." /></>;
  if (r.state === "error") return <><PageHeader title="Manage event" /><ErrorState title="This event can't be read right now" body="Check your signal and try again in a minute." /></>;
  if (!r.event) notFound();
  const e = r.event;
  if (!r.canRun) {
    return <><PageHeader title={e.name} /><EmptyState icon="lock" title="Only the people running this event can change it" action={{ label: "Back to the event", href: `/event/${e.id}` }} /></>;
  }
  const base = `/event/${e.id}/manage`;
  const hidden = { event: e.id };
  return (
    <>
      <PageHeader title={e.name} sub={<>Producer tools · <Link href={`/event/${e.id}`}>See it as visitors do</Link></>}
        action={<Badge tone={e.status === "draft" ? "warn" : "ok"}>{e.status === "draft" ? "Draft" : "Published"}</Badge>} />
      {sp.made === "1" && <p role="status" className="mb-4 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3">Event made as a draft. Add tickets, a map and video, then publish it.</p>}
      <Tabs label="Producer tools" current={tab} items={[
        { key: "details", label: "Details", href: base },
        { key: "tickets", label: "Tickets and visit", href: `${base}?tab=tickets` },
        { key: "map", label: "Venue map", href: `${base}?tab=map` },
        { key: "video", label: "Video", href: `${base}?tab=video` },
        { key: "timing", label: "Timing files", href: `${base}?tab=timing` },
      ]} />
      <div className="grid max-w-[1000px] gap-6">
        {tab === "details" && <Details e={e} hidden={hidden} />}
        {tab === "tickets" && <TicketsTab id={e.id} hidden={hidden} />}
        {tab === "map" && <MapTab e={e} hidden={hidden} />}
        {tab === "video" && <VideoTab id={e.id} hidden={hidden} />}
        {tab === "timing" && <TimingTab id={e.id} hidden={hidden} />}
      </div>
    </>
  );
}

async function Details({ e, hidden }: { e: EventRow; hidden: Record<string, string> }) {
  const prod = e.status === "draft" ? await producerStatus() : "approved";
  return (
    <>
      <Card className="grid gap-3">
        <h2>{e.status === "draft" ? "Publish" : "Published"}</h2>
        {e.status === "draft" ? (
          <>
            <p className="text-[15.5px]">Members can&apos;t see a draft. Publish when the details are right.</p>
            {prod !== "approved" && (
              <p className="text-[15.5px]">{prod === "pending" ? "We're checking your producer request. You can publish once staff approve it." : "Publishing needs a producer account (free; staff check by hand). Ask below."}</p>
            )}
            <ActForm action={publishEventAction} hidden={{ ...hidden, to: "published" }} submit="Publish event" />
          </>
        ) : (
          <>
            <p className="text-[15.5px]">Members can see this event, save it, plan a visit and watch video.</p>
            <ActForm action={publishEventAction} hidden={{ ...hidden, to: "draft" }} submit="Move back to draft" variant="secondary" />
          </>
        )}
      </Card>
      {e.status === "draft" && prod === "none" && (
        <Card tone="cream" className="grid gap-3">
          <h2>Ask to be a producer</h2>
          <ActForm action={applyProducerAction} submit="Send request" reset>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Name your events run under" htmlFor="pa-org"><TextInput id="pa-org" name="org" required autoComplete="organization" /></Field>
              <Field label="Website (optional)" htmlFor="pa-web"><TextInput id="pa-web" name="website" type="url" inputMode="url" placeholder="https://" /></Field>
            </div>
            <Field label="Anything that helps us check (optional)" htmlFor="pa-about"><TextArea id="pa-about" name="about" maxLength={2000} /></Field>
          </ActForm>
        </Card>
      )}
      <Card className="grid gap-3">
        <h2>Event details</h2>
        <ActForm action={updateEventAction} hidden={hidden} submit="Save details">
          <EventFields e={e} />
        </ActForm>
      </Card>
    </>
  );
}


async function MapTab({ e, hidden }: { e: EventRow; hidden: Record<string, string> }) {
  const v = await visitBundle(e.id, e.venue_map_path);
  return (
    <>
      <Card className="grid gap-3">
        <h2>{v.mapUrl ? "Change the map picture" : "Add a map picture"}</h2>
        <p className="text-[15.5px]">A photo or drawing of the grounds (JPG, PNG or WebP, up to 10 MB). Then tap it to drop pins for rings, stalls, parking, food, restrooms and first aid.</p>
        <ActForm action={mapImageAction} hidden={hidden} submit={v.mapUrl ? "Upload new picture" : "Upload picture"} reset>
          <Field label="Map picture" htmlFor="m-file"><input id="m-file" name="map" type="file" accept="image/jpeg,image/png,image/webp" required className="input min-h-14 py-3 md:min-h-12" /></Field>
        </ActForm>
      </Card>
      {v.mapUrl ? (
        <section aria-labelledby="pins-h" className="grid gap-3">
          <h2 id="pins-h">Pins</h2>
          <MapEditor eventId={e.id} url={v.mapUrl} pins={v.pins.rows} />
        </section>
      ) : e.venue_map_path ? <ErrorState title="The map picture can't be shown right now" body="Try again in a minute." /> : null}
    </>
  );
}

async function VideoTab({ id, hidden }: { id: string; hidden: Record<string, string> }) {
  const [s, cls, tz] = await Promise.all([eventStreams(id), eventClasses(id), getTz()]);
  if (s.state === "missing") return <EmptyState icon="video" title="Event video isn't switched on yet" body="Nothing is lost. Check back soon." />;
  const now = new Date();
  return (
    <>
      <section aria-labelledby="vl-h" className="grid gap-3">
        <h2 id="vl-h">Video links</h2>
        {s.state === "error" ? <ErrorState title="Video links can't be read right now" />
          : !s.rows.length ? <p className="text-[15.5px] text-muted">No video yet. Add a live stream or replay link below.</p>
            : (
              <ul className="grid gap-4 md:grid-cols-2">
                {s.rows.map((x) => (
                  <li key={x.id} className="grid content-start gap-2">
                    <StreamCard s={x} now={now} tz={tz} embed={false} />
                    <div className="flex flex-wrap gap-2">
                      {x.kind === "live" && (
                        <ActForm action={streamLiveAction} hidden={{ ...hidden, stream: x.id, on: x.is_live ? "0" : "1" }} variant={x.is_live ? "secondary" : "primary"} size="sm" inline
                          submit={<>{x.is_live ? "Mark not live" : "Mark live now"}<span className="sr-only">: {x.title}</span></>} />
                      )}
                      <ActForm action={deleteStreamAction} sure="Tap again to remove" hidden={{ ...hidden, stream: x.id }} variant="ghost" size="sm" inline submit={<>Remove<span className="sr-only"> {x.title}</span></>} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
      </section>
      <Card tone="cream" className="grid gap-3">
        <h3>Add a stream or replay</h3>
        <p className="text-[15px]">Paste the link from YouTube or Vimeo (it plays right on the event page) or from your streaming provider (we link to it).</p>
        <ActForm action={addStreamAction} hidden={hidden} submit="Add video link" reset>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Name" htmlFor="s-title"><TextInput id="s-title" name="title" required maxLength={120} placeholder="For example: Main arena" /></Field>
            <Field label="Link" htmlFor="s-url"><TextInput id="s-url" name="url" type="url" required inputMode="url" placeholder="https://" /></Field>
            <Field label="Kind" htmlFor="s-kind"><Select id="s-kind" name="kind" defaultValue="live"><option value="live">Live stream</option><option value="replay">Replay</option></Select></Field>
            <Field label="Class (optional)" htmlFor="s-class">
              <Select id="s-class" name="class" defaultValue=""><option value="">Whole event</option>{cls.rows.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
            </Field>
            <Field label="Day (optional)" htmlFor="s-day"><TextInput id="s-day" name="day" type="date" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Starts" htmlFor="s-st"><TextInput id="s-st" name="startTime" type="time" /></Field>
              <Field label="Ends" htmlFor="s-et"><TextInput id="s-et" name="endTime" type="time" /></Field>
            </div>
          </div>
          <label className="flex min-h-12 items-center gap-3 font-semibold"><input type="checkbox" name="live" className="h-6 w-6 accent-teal" />It&apos;s live right now</label>
        </ActForm>
      </Card>
    </>
  );
}
