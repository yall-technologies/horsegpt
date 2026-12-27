import { type EventPage } from "@/lib/data/events";
import { money } from "@/lib/events-core";
import { buttonClass } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { Icon } from "@core/ui/icons";
import { Field, Select, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { extraAction, removeExtraAction } from "../../actions";

import type { CardFee, Owes } from "@features/events-entries";
import { CreditCard, PayCard } from "@features/events-entries/server";
import { Section } from "./section";

export function OweSection({ page, card }: { page: EventPage; card: { owed: Owes | null; partsMax: number; justPaid: boolean; canPay: boolean; fee: CardFee } }) {
  const e = page.event;
  const t = page.total;
  const addOns = page.extras.filter((x) => x.kind !== "stall" && x.kind !== "rv" && x.kind !== "office_fee");
  const active = page.entries.filter((x) => x.status !== "scratched" && x.status !== "cancelled");
  return (
    <Section id="owe" title="What you owe" sub="Entries, extras and stalls you've asked for at this event.">
      <Card className="grid gap-3">
        <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {[["Entries", t?.entries_cents ?? 0], ["Extras", t?.extras_cents ?? 0], ["Stalls and RV", t?.stalls_cents ?? 0]].map(([k, v]) => (
            <div key={k} className="rounded-[12px] bg-side px-3 py-2"><dt className="text-[14px] text-muted">{k}</dt><dd className="text-[19px] font-bold num">{money(v)}</dd></div>
          ))}
          <div className="rounded-[12px] border border-[#BFDDD8] bg-teal-soft px-3 py-2"><dt className="text-[14px]">Total owed</dt><dd className="text-[22px] font-bold num" data-testid="total-owed">{money(t?.total_cents ?? 0)}</dd></div>
        </dl>
        {card.owed && <CreditCard event={e} owed={card.owed} />}
        {card.owed && <PayCard event={e} owed={card.owed} partsMax={card.partsMax} justPaid={card.justPaid} canPay={card.canPay} fee={card.fee} />}
        <p className="text-[15.5px]">{card.canPay ? "Or pay the organizer yourself." : <strong>HorseGPT doesn&apos;t take card payments.</strong>} You pay the organizer directly{e.payment_link ? " on their payment page" : " at the show office"}. The office marks your entries paid.</p>
        {e.payment_link
          ? <a href={e.payment_link} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "md", "justify-self-start")}><Icon name="link" />Pay the organizer<span className="sr-only"> (opens their payment page)</span></a>
          : <p className="text-[15px] text-muted">The organizer hasn&apos;t posted a payment link.{e.contact ? ` Contact: ${e.contact}` : ""}</p>}
      </Card>
      {(addOns.length > 0 || page.entryExtras.length > 0) && e.status !== "draft" && (
        <div className="grid gap-2">
          <h3>{addOns.length > 0 ? "Add sidepots and extras" : "Extras"}</h3>
          {addOns.length > 0 && (
            <EventForm action={extraAction} hidden={{ slug: e.slug, event: e.id }} submit="Add to my total" variant="secondary">
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Extra" htmlFor="ex-extra">
                  <Select id="ex-extra" name="extra" defaultValue="">
                    <option value="" disabled>Pick one</option>
                    {addOns.map((x) => <option key={x.id} value={x.id}>{x.label} · {money(x.price_cents)}</option>)}
                  </Select>
                </Field>
                <Field label="How many" htmlFor="ex-qty"><TextInput id="ex-qty" name="qty" type="number" min={1} max={50} defaultValue={1} /></Field>
                {active.length > 0 && (
                  <Field label="For entry (optional)" htmlFor="ex-entry">
                    <Select id="ex-entry" name="entry" defaultValue="">
                      <option value="">Not tied to an entry</option>
                      {active.map((x) => <option key={x.id} value={x.id}>{page.classes.find((c) => c.id === x.class_id)?.name} · {x.horse_name}</option>)}
                    </Select>
                  </Field>
                )}
              </div>
            </EventForm>
          )}
          {page.entryExtras.length > 0 && (
            <ul className="grid gap-1">
              {page.entryExtras.map((y) => {
                const x = page.extras.find((z) => z.id === y.event_extra_id);
                return (
                  <li key={y.id} className="flex flex-wrap items-center gap-2 rounded-[12px] bg-side px-3 py-1.5">
                    <span className="min-w-0 long-text">{x?.label ?? "Extra"} × {y.qty} · {money(y.price_cents * y.qty)}</span>
                    {x?.kind === "office_fee" ? <span className="ml-auto text-[15px] text-muted">Office charge, added with your entries</span>
                      : <EventForm action={removeExtraAction} hidden={{ slug: e.slug, id: y.id }} variant="ghost" size="sm" inline className="ml-auto" submit={<>Remove<span className="sr-only"> {x?.label}</span></>} />}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Section>
  );
}
