import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActForm } from "@/components/events-extra/act-form";
import { MapEditor } from "@/components/events-extra/map-editor";
import { StreamCard } from "@/components/events-extra/stream-card";
import { TimingImport } from "@/components/events-extra/timing-import";
import { dollars } from "@/lib/auction";
import { SALE_LABEL } from "@/lib/event-media";
import {
  eventClasses, eventStreams, eventTicketSales, getEvent, producerStatus, stagedRows, timingUploads, visitBundle, type EventRow, type TicketOrder,
} from "@/lib/data/events-extra";
import { salesTotals } from "@/lib/event-tickets";
import { timeIn } from "../../_parts";
import type { Loaded } from "@core/data/safe";
import { getTz } from "@core/config/tz";
import {
  addStreamAction, addTicketAction, applyProducerAction, deleteStreamAction, deleteTicketAction, discardUploadAction, mapImageAction,
  publishEventAction, publishTimingAction, removeRowAction, streamLiveAction, updateEventAction, visitInfoAction,
} from "../../actions";
import { EventFields } from "../../new/event-fields";

import { need } from "@core/data/need";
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

async function TicketsTab({ id, hidden }: { id: string; hidden: Record<string, string> }) {
  const [v, sales, tz] = await Promise.all([visitBundle(id, null), eventTicketSales(id), getTz()]);
  if (v.tickets.state === "missing") return <EmptyState icon="ticket" title="Tickets aren't switched on yet" body="Nothing is lost. Check back soon." />;
  const info = v.info;
  return (
    <>
      <section aria-labelledby="t-h" className="grid gap-3">
        <h2 id="t-h">Spectator tickets</h2>
        {v.tickets.state === "error" ? <ErrorState title="Tickets can't be read right now" />
          : !v.tickets.rows.length ? <p className="text-[15.5px] text-muted">No tickets yet. Add the first one below.</p>
            : (
              <ul className="grid gap-2">
                {v.tickets.rows.map((t) => (
                  <li key={t.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4 md:grid-cols-[1fr_auto] md:items-center">
                    <div className="min-w-0">
                      <p className="font-semibold long-text">{t.name} · <span className="num">{t.sale === "free" ? "Free" : dollars(t.price_cents)}</span></p>
                      <p className="text-[15px] text-muted long-text">{SALE_LABEL[t.sale]}{t.buy_url ? ` · ${t.buy_url}` : ""}</p>
                    </div>
                    <ActForm action={deleteTicketAction} hidden={{ ...hidden, ticket: t.id }} submit={<>Remove<span className="sr-only"> {t.name}</span></>} variant="ghost" size="sm" inline />
                  </li>
                ))}
              </ul>
            )}
        <Card tone="cream" className="grid gap-3">
          <h3>Add a ticket</h3>
          <ActForm action={addTicketAction} hidden={hidden} submit="Add ticket" reset>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Ticket name" htmlFor="t-name"><TextInput id="t-name" name="name" required maxLength={80} placeholder="For example: Adult day pass" /></Field>
              <Field label="Price in dollars" htmlFor="t-price"><TextInput id="t-price" name="price" inputMode="decimal" placeholder="15" /></Field>
              <Field label="How people buy it" htmlFor="t-sale">
                <Select id="t-sale" name="sale" defaultValue="link">
                  <option value="link">{SALE_LABEL.link}</option>
                  <option value="gate">{SALE_LABEL.gate}</option>
                  <option value="free">{SALE_LABEL.free}</option>
                  <option value="stripe">{SALE_LABEL.stripe}</option>
                </Select>
              </Field>
              <Field label="Link to your ticket seller" hint="Needed when people buy from your ticket site" htmlFor="t-url">
                <TextInput id="t-url" name="buyUrl" type="url" inputMode="url" placeholder="https://" aria-describedby="t-url-hint" />
              </Field>
            </div>
            <Field label="Note (optional)" htmlFor="t-note"><TextInput id="t-note" name="note" maxLength={300} placeholder="For example: Kids under 6 free with an adult" /></Field>
          </ActForm>
        </Card>
      </section>
      <CardSales sales={sales} tz={tz} />
      <section aria-labelledby="v-h" className="grid gap-3">
        <h2 id="v-h">Visitor info</h2>
        <Card className="grid gap-3">
          <ActForm action={visitInfoAction} hidden={hidden} submit="Save visitor info">
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Parking" htmlFor="v-park"><TextArea id="v-park" name="parking" maxLength={1000} defaultValue={info?.parking ?? ""} placeholder="Where to park and what it costs" /></Field>
              <Field label="Food" htmlFor="v-food"><TextArea id="v-food" name="food" maxLength={1000} defaultValue={info?.food ?? ""} placeholder="Concessions, hours, coolers allowed?" /></Field>
              <Field label="Gates and ticket office" htmlFor="v-gates"><TextArea id="v-gates" name="gates" maxLength={500} defaultValue={info?.gates ?? ""} placeholder="When gates open" /></Field>
              <Field label="Getting there" htmlFor="v-there"><TextArea id="v-there" name="getting_there" maxLength={1000} defaultValue={info?.getting_there ?? ""} placeholder="Which entrance to use" /></Field>
            </div>
            <Field label="Access and seating help" htmlFor="v-acc"><TextArea id="v-acc" name="accessibility" maxLength={1000} defaultValue={info?.accessibility ?? ""} placeholder="Accessible parking, seating and restrooms" /></Field>
          </ActForm>
        </Card>
        <p className="text-[15px] text-muted">The schedule comes from the classes and times you post for the event.</p>
      </section>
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
                      <ActForm action={deleteStreamAction} hidden={{ ...hidden, stream: x.id }} variant="ghost" size="sm" inline submit={<>Remove<span className="sr-only"> {x.title}</span></>} />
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

async function TimingTab({ id, hidden }: { id: string; hidden: Record<string, string> }) {
  const [cls, ups] = await Promise.all([eventClasses(id), timingUploads(id)]);
  if (ups.state === "missing") return <EmptyState icon="doc" title="Timing files aren't switched on yet" body="Nothing is lost. Check back soon." />;
  const drafts = ups.rows.filter((u) => u.status === "uploaded");
  const done = ups.rows.filter((u) => u.status !== "uploaded");
  const draftRows = await Promise.all(drafts.map((u) => stagedRows(u.id)));
  return (
    <>
      <Card className="grid gap-3">
        <h2>Import a timing file</h2>
        <TimingImport eventId={id} classes={cls.rows.map((c) => ({ id: c.id, name: c.name }))} />
        <p className="text-[14.5px] text-muted">Live links straight from a timer need each maker&apos;s own connection, so for now export the file from the timer or scoring software and add it here.</p>
      </Card>
      {ups.state === "error" && <ErrorState title="Timing files can't be read right now" body="Try again in a minute." />}
      {drafts.map((u, i) => (
        <section key={u.id} aria-labelledby={`d-${u.id}`} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={`d-${u.id}`} className="min-w-0 flex-1 long-text">Draft: {u.class_name ?? "Class"} · {u.file_name}</h2>
            {u.flagged > 0 ? <Badge tone="warn">{u.flagged} to fix</Badge> : <Badge tone="ok">Ready to publish</Badge>}
          </div>
          <div className="overflow-x-auto rounded-[12px] border border-line" tabIndex={0} role="region" aria-label={`Draft rows for ${u.class_name ?? "this class"}`}>
            <table className="w-full min-w-[640px] text-left text-[15px]">
              <caption className="sr-only">Draft rows for {u.class_name ?? "this class"}</caption>
              <thead className="bg-side"><tr>{["Place", "Back", "Rider", "Horse", "Time", "Match", ""].map((h, k) => <th key={k} scope="col" className="px-3 py-2 font-semibold">{h || <span className="sr-only">Actions</span>}</th>)}</tr></thead>
              <tbody>
                {need(draftRows[i], "draftRows[i]").rows.map((r) => {
                  const bad = (r.issues ?? []).length > 0 || r.match_status === "needs_review";
                  return (
                    <tr key={r.id} className="border-t border-line align-top">
                      <td className="px-3 py-2 num font-semibold">{r.place ?? "—"}</td>
                      <td className="px-3 py-2 num">{r.back_number ?? ""}</td>
                      <td className="px-3 py-2">{r.rider_name ?? ""}</td>
                      <td className="px-3 py-2">{r.horse_name ?? ""}</td>
                      <td className="px-3 py-2 num">{r.time_text ?? ""}{r.raw?.penalties ? <span className="block text-[13.5px] text-muted">incl. {r.raw.penalties}s penalty</span> : null}</td>
                      <td className="px-3 py-2 text-[14.5px]">
                        {r.match_status === "matched" ? "Matched to an entry" : r.match_status === "needs_review" ? <strong className="text-error">Check: {r.raw?.note}</strong> : "No entry found"}
                        {r.raw?.note && r.match_status === "matched" && <span className="block text-muted">{r.raw.note}</span>}
                        {(r.issues ?? []).map((x) => <span key={x} className="block font-semibold text-error">{x}</span>)}
                      </td>
                      <td className="px-3 py-2">
                        {bad && <ActForm action={removeRowAction} hidden={{ ...hidden, upload: u.id, row: r.id }} variant="ghost" size="sm" inline note={false}
                          submit={<>Remove<span className="sr-only"> row {r.row_no}</span></>} />}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
            <ActForm action={publishTimingAction} hidden={{ ...hidden, upload: u.id }} submit="Publish results">
              <Field label="Your name, to confirm you have the right to post these times" htmlFor={`pn-${u.id}`}>
                <TextInput id={`pn-${u.id}`} name="name" required maxLength={120} autoComplete="name" />
              </Field>
            </ActForm>
            <ActForm action={discardUploadAction} hidden={{ ...hidden, upload: u.id }} submit="Throw away draft" variant="ghost" />
          </div>
        </section>
      ))}
      {done.length > 0 && (
        <section aria-labelledby="pub-h" className="grid gap-2">
          <h2 id="pub-h">Published files</h2>
          <ul className="grid gap-2">
            {done.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-card px-4 py-3">
                <span className="min-w-0 flex-1 long-text"><span className="font-semibold">{u.class_name ?? "Class"}</span> · {u.file_name} · {u.rows} rows</span>
                <Badge tone={u.status === "published" ? "ok" : "neutral"}>{u.status === "published" ? "Published" : u.status === "confirmed" ? "Publishing" : u.status}</Badge>
              </li>
            ))}
          </ul>
          <ButtonLink href={`/event/${id}`} variant="secondary" className="justify-self-start">See results on the event page</ButtonLink>
        </section>
      )}
    </>
  );
}

// Card ticket sales for this event: the count and money taken (refunds left out), then each sale, newest first.
function CardSales({ sales, tz }: { sales: Loaded<TicketOrder>; tz: string }) {
  if (sales.state === "missing") return null;
  const t = salesTotals(sales.rows);
  return (
    <section aria-labelledby="s-h" className="grid gap-3">
      <h2 id="s-h">Card ticket sales</h2>
      {sales.state === "error" ? <ErrorState title="Sales can't be read right now" />
        : !sales.rows.length ? <p className="text-[15.5px] text-muted">No card sales yet. Sales show here as soon as someone pays.</p>
          : (
            <>
              <p className="text-[16px] font-semibold" data-testid="ticket-sales-count">
                <span className="num">{t.tickets}</span> {t.tickets === 1 ? "ticket" : "tickets"} sold in <span className="num">{t.orders}</span> {t.orders === 1 ? "sale" : "sales"} · <span className="num">{dollars(t.cents)}</span>
                {t.refunded > 0 && <span className="font-normal text-muted"> · {t.refunded} refunded</span>}
              </p>
              {sales.rows.some((o) => o.test_mode) && <p className="text-[15px] text-muted">Test mode: these are test card payments, no real money moved.</p>}
              <ul className="grid gap-2" aria-label="Card ticket sales">
                {sales.rows.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
                    <span className="long-text"><span className="num">{o.qty}</span> × {o.ticket_name} · <span className="num">{dollars(o.amount_cents)}</span></span>
                    <span className="flex items-center gap-2 text-[14px] text-muted">{timeIn(o.paid_at, tz)}{o.status === "refunded" ? <Badge tone="warn">Refunded</Badge> : <Badge tone="ok">Paid</Badge>}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
    </section>
  );
}
