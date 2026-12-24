import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActForm } from "@/components/events-extra/act-form";
import { dollars } from "@/lib/auction";
import { SALE_LABEL } from "@/lib/event-media";
import { eventTicketSales, visitBundle, type TicketOrder } from "@/lib/data/events-extra";
import { salesTotals } from "@/lib/event-tickets";
import { timeIn } from "../../../_parts";
import type { Loaded } from "@core/data/safe";
import { getTz } from "@core/config/tz";
import { addTicketAction, deleteTicketAction, visitInfoAction } from "../../../actions";

export async function TicketsTab({ id, hidden }: { id: string; hidden: Record<string, string> }) {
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
                    <ActForm action={deleteTicketAction} sure="Tap again to remove" hidden={{ ...hidden, ticket: t.id }} submit={<>Remove<span className="sr-only"> {t.name}</span></>} variant="ghost" size="sm" inline />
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
