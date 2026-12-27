import { EventForm } from "@/components/events/event-form";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Badge } from "@core/ui/badge";
import { money } from "@/lib/events-core";
import { savePartnerAction } from "../actions/save-partner";
import { savePartnerSalesAction } from "../actions/save-partner-sales";
import { videoMoney, type VideoPartner } from "../data/clips";
import { Line, Section } from "./section";

const monthName = (d: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(d));

function PartnerFields({ p }: { p?: VideoPartner }) {
  const key = p?.id ?? "new";
  return (
    <>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Name" htmlFor={`vn-${key}`}><TextInput id={`vn-${key}`} name="name" required maxLength={80} defaultValue={p?.name} placeholder="Sample Creek Video" /></Field>
        <Field label="Web address" htmlFor={`vs-${key}`}><TextInput id={`vs-${key}`} name="site" type="url" maxLength={300} defaultValue={p?.site ?? ""} placeholder="https://" /></Field>
        <Field label="Our share, percent" htmlFor={`vp-${key}`}><TextInput id={`vp-${key}`} name="share" type="number" min={0} max={100} step="any" required defaultValue={p ? Number(p.share_percent) : ""} /></Field>
      </div>
      <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" name="on" value="1" defaultChecked={p?.is_on} className="h-5 w-5 accent-teal" />On, so show offices can pick them</label>
    </>
  );
}

/** Staff: video partners, what they sold each month, and our share. */
export async function VideoPartnersAdmin() {
  const { partners, sales, failed } = await videoMoney();
  const names = new Map(partners.map((p) => [p.id, p.name]));
  return (
    <Section id="video-partners" title="Video partners" sub="Companies that film runs at shows.">
      {failed ? <Line>Video partners didn&apos;t load. Refresh the page.</Line> : !partners.length && <Line>No video partners yet.</Line>}
      <ul className="grid gap-2">{partners.map((p) => (
        <li key={p.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
          <p className="long-text flex flex-wrap items-center gap-2 font-semibold">{p.name}<Badge tone={p.is_on ? "ok" : "neutral"}>{p.is_on ? "On" : "Off"}</Badge></p>
          <p className="break-all text-[15px] text-muted">{p.site ? `${p.site} · ` : ""}Our share {Number(p.share_percent)}%</p>
          <details>
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal-dark underline underline-offset-4">Edit<span className="sr-only"> {p.name}</span></summary>
            <EventForm key={JSON.stringify(p)} action={savePartnerAction} hidden={{ id: p.id }} submit={<>Save<span className="sr-only"> {p.name}</span></>} size="sm" className="mt-2"><PartnerFields p={p} /></EventForm>
          </details>
        </li>))}</ul>
      <h3>New video partner</h3>
      <EventForm action={savePartnerAction} submit="Add partner"><PartnerFields /></EventForm>
      {partners.length > 0 && (
        <>
          <h3>Monthly sales</h3>
          <EventForm action={savePartnerSalesAction} submit="Save month">
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Partner" htmlFor="sale-partner"><Select id="sale-partner" name="partner" required defaultValue=""><option value="" disabled>Pick one</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
              <Field label="Month" htmlFor="sale-month"><TextInput id="sale-month" name="month" type="month" required /></Field>
              <Field label="Sales in dollars" htmlFor="sale-amount"><TextInput id="sale-amount" name="sales" inputMode="decimal" required /></Field>
            </div>
          </EventForm>
          {!sales.length ? <Line>No sales entered yet.</Line> : (
            <ul className="grid gap-2">{sales.map((s) => (
              <li key={s.id} className="long-text rounded-[12px] border border-line bg-card px-4 py-3 num">
                <strong>{monthName(s.month)} · {names.get(s.partner_id)}</strong><br />Sales {money(s.sales_cents)} · share {Number(s.share_percent)}% · our share {money(s.share_cents)}
              </li>))}</ul>
          )}
        </>
      )}
    </Section>
  );
}
