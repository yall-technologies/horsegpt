import type { Metadata } from "next";
import { requireStaff } from "../data/staff";
import { db } from "@core/data/db";
import { getTz } from "@core/config/tz";
import { Badge } from "@core/ui/badge";
import { PageHeader } from "@core/ui/page-header";
import { EventForm } from "@/components/events/event-form";
import { dateRange, when } from "@/lib/events-core";
import { readNowAction } from "../actions/read-now";
import { recheckNamesAction } from "../actions/recheck-names";
import { sameAction } from "../actions/same";
import { sourceSwitchAction } from "../actions/source-switch";
import { readRows } from "../data/call";
import type { Edit } from "../data/event-more";
import { FindsAdmin } from "./finds-admin";
import { EditRows } from "./fixes";
import { VideoPartnersAdmin } from "./partners-admin";
import { linkClass, Section } from "./section";

export const eventsAdminMetadata: Metadata = { title: "Events" };
type Source = { key: string; name: string; is_on: boolean; finished_at: string | null; last_seen: number | null; last_new: number | null; last_problem: string | null };
type Pair = { a_id: string; a_slug: string; a_name: string; b_id: string; b_slug: string; b_name: string; starts_on: string; state: string | null; alike: number };

/** Staff: where events come from, listings that look like the same show, and corrections waiting. */
export async function EventsAdminPage() {
  await requireStaff();
  const { sb } = await db();
  const [sources, pairs, edits, tz] = await Promise.all([sb.from("event_sources").select("key,name,is_on,finished_at,last_seen,last_new,last_problem").order("name"), readRows<Pair>("admin_event_copies"), readRows<Edit>("event_edits_open"), getTz()]);
  return (
    <div className="mx-auto grid max-w-[1000px] gap-7">
      <PageHeader title="Events" sub="Outside sources, doubles and corrections. Limits and word lists are under Settings, Events and entries." />
      <Section id="sources" title="Outside sources">
        <ul className="grid gap-2">{((sources.data ?? []) as Source[]).map((s) => (
          <li key={s.key} className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
            <p className="flex flex-wrap items-center gap-2 font-semibold">{s.name}<Badge tone={s.is_on ? "ok" : "neutral"}>{s.is_on ? "On" : "Off"}</Badge></p>
            <p className="text-[15px] text-muted">{s.finished_at ? `Last read ${when(s.finished_at, tz)}: ${s.last_seen ?? 0} events, ${s.last_new ?? 0} new.` : "Never read yet."}</p>
            {s.last_problem && <p role="alert" className="text-[15px] text-error">{s.last_problem}</p>}
            <EventForm key={String(s.is_on)} action={sourceSwitchAction} hidden={{ key: s.key, on: s.is_on ? "0" : "1" }} inline size="sm" variant="secondary" submit={<>{s.is_on ? "Turn off" : "Turn on"}<span className="sr-only"> {s.name}</span></>} />
          </li>))}</ul>
        <div className="flex flex-wrap gap-2"><EventForm action={readNowAction} submit="Read sources now" inline size="sm" /><EventForm action={recheckNamesAction} submit="Check names against the word list" inline size="sm" variant="secondary" /></div>
      </Section>
      <Section id="finds" title="Events the AI found" sub="Members see an event only after you add it."><FindsAdmin /></Section>
      <Section id="copies" title="Could be the same show" sub="Keep the one with entries or the better details. Saves, going and follows move over.">
        {!pairs.rows.length ? <p>Nothing to look at.</p> : <ul className="grid gap-2">{pairs.rows.map((p) => (
          <li key={p.a_id + p.b_id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
            <p><a href={`/events/${p.a_slug}`} className={linkClass}>{p.a_name}</a> and <a href={`/events/${p.b_slug}`} className={linkClass}>{p.b_name}</a></p>
            <p className="text-[15px] text-muted">{dateRange(p.starts_on, null)} · {p.state} · names {p.alike}% alike</p>
            <div className="flex flex-wrap gap-2">
              <EventForm action={sameAction} hidden={{ keep: p.a_id, drop: p.b_id, same: "1" }} inline size="sm" submit="Same: keep the first" />
              <EventForm action={sameAction} hidden={{ keep: p.b_id, drop: p.a_id, same: "1" }} inline size="sm" submit="Same: keep the second" />
              <EventForm action={sameAction} hidden={{ keep: p.a_id, drop: p.b_id, same: "0" }} inline size="sm" variant="ghost" submit="Not the same" />
            </div>
          </li>))}</ul>}
      </Section>
      <Section id="edits" title="Corrections and reports">{edits.rows.length ? <EditRows rows={edits.rows} tz={tz} named /> : <p>Nothing waiting.</p>}</Section>
      <VideoPartnersAdmin />
    </div>
  );
}
