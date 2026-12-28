import { type EventPage, type MyHorse } from "@/lib/data/events";
import { dateRange, EXTRA_LABEL, money, horseLabel } from "@/lib/events-core";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { Field, Select, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { cancelStallAction, stallAction } from "../../actions";

import { need } from "@core/data/need";
import { StableNear, StallFriends } from "@features/events-entries/server";
import { Section } from "./section";
import { HorseOptions } from "@/components/horses/horse-options";

export function StallSection({ page, horses, open, people }: { page: EventPage; horses: MyHorse[]; open: boolean; people?: { user_id: string; name: string }[] }) {
  const e = page.event;
  const offers = page.extras.filter((x) => x.kind === "stall" || x.kind === "rv");
  return (
    <Section id="stalls" title="Stalls and RV" sub="Ask for a stall or RV spot. The office confirms it and assigns the number.">
      <StallFriends event={e.id} />
      {offers.length === 0 ? <p className="rounded-[12px] border border-line bg-card px-4 py-3">This event hasn&apos;t posted stalls or RV spots.</p> : (
        <>
          <ul className="grid gap-1">
            {offers.map((x) => <li key={x.id} className="text-[15.5px]">{x.label}: <strong className="num">{money(x.price_cents)}</strong>{x.per_night ? " a night" : ""}{x.qty_available != null ? ` · ${x.qty_available} in all` : ""}</li>)}
          </ul>
          {open && (
            <Card>
              <EventForm action={stallAction} hidden={{ slug: e.slug, event: e.id }} submit="Ask for it">
                <div className="grid gap-3 md:grid-cols-3">
                  <Field label="What" htmlFor="st-extra">
                    <Select id="st-extra" name="extra" defaultValue={`${need(offers[0], "offers[0]").id}:${need(offers[0], "offers[0]").kind}`}>
                      {offers.map((x) => <option key={x.id} value={`${x.id}:${x.kind}`}>{x.label}</option>)}
                    </Select>
                  </Field>
                  <Field label="Arrive" htmlFor="st-arrive"><TextInput id="st-arrive" name="arrive" type="date" required defaultValue={e.starts_on} /></Field>
                  <Field label="Leave" htmlFor="st-depart"><TextInput id="st-depart" name="depart" type="date" required defaultValue={e.ends_on ?? e.starts_on} /></Field>
                  <Field label="How many" htmlFor="st-qty"><TextInput id="st-qty" name="qty" type="number" min={1} max={20} defaultValue={1} /></Field>
                  {horses.length > 0 && (
                    <Field label="Horse (optional)" htmlFor="st-horse">
                      <Select id="st-horse" name="horse" defaultValue=""><option value="">Not set</option><HorseOptions horses={horses.map((h) => ({ id: h.id, name: horseLabel(h) }))} /></Select>
                    </Field>
                  )}
                  <StableNear event={e.id} people={people} />
                  <Field label="Note (optional)" htmlFor="st-note"><TextInput id="st-note" name="note" maxLength={500} placeholder="For example: next to Smith barn" /></Field>
                </div>
              </EventForm>
            </Card>
          )}
        </>
      )}
      {page.stalls.length > 0 && (
        <ul className="grid gap-2" aria-label="Your stall and RV bookings">
          {page.stalls.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-2 rounded-[14px] border border-line bg-card p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{EXTRA_LABEL[b.kind]} × {b.qty}{b.stall_label ? ` · #${b.stall_label}` : ""}</p>
                <p className="text-[15px] text-muted">{dateRange(b.arrive_on, b.depart_on)}</p>
              </div>
              <Badge tone={b.status === "cancelled" ? "danger" : b.status === "requested" ? "warn" : "ok"}>{({ requested: "Asked for", confirmed: "Confirmed", checked_in: "Checked in", cancelled: "Cancelled" } as Record<string, string>)[b.status]}</Badge>
              {b.status === "requested" && <EventForm action={cancelStallAction} hidden={{ slug: e.slug, id: b.id }} variant="ghost" size="sm" inline submit={<>Cancel<span className="sr-only"> {EXTRA_LABEL[b.kind]} booking</span></>} />}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
