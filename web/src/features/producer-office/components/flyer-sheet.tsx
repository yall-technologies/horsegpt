import { QrCode } from "@/components/events/qr";
import { eventDates, money, whenIn } from "@/lib/producer-core";
import type { OrgEvent } from "@/lib/data/producer";
import type { Flyer } from "../data/flyer-read";
import { PrintTable } from "./print-shell";

const QR_SIZE = 130;

export function FlyerSheet({ event: e, flyer: f, tz }: { event: OrgEvent; flyer: Flyer; tz: string }) {
  return (
    <article className="grid gap-3 text-[14px] leading-snug">
      <header className="border-b-4 border-black pb-2 text-center">
        <h1 className="text-[34px] leading-tight">{e.name}</h1>
        <p className="text-[18px] font-bold">{eventDates(e.starts_on, e.ends_on)}</p>
        {f.place && <p className="text-[16px]">{f.place}</p>}
        {e.entries_close_at && <p className="text-[16px] font-bold">Entries close {whenIn(e.entries_close_at, tz)}</p>}
      </header>
      {Number(e.added_money_cents) > 0 && <p className="text-center text-[18px] font-bold">{money(e.added_money_cents)} added money for the event</p>}
      {f.classes.length > 0 && (
        <PrintTable caption="Classes" head={["Class", "Starts", "Entry fee", "Office charge in the fee", "Added money", "Divisions"]}>
          {f.classes.map((c) => (
            <tr key={c.id}>
              <td>{c.name}</td>
              <td>{c.starts_at ? whenIn(c.starts_at, tz) : ""}</td>
              <td>{money(c.entry_fee_cents)}</td>
              <td>{Number(c.office_fee_cents) ? money(c.office_fee_cents) : ""}</td>
              <td>{Number(c.added_money_cents) ? money(c.added_money_cents) : ""}</td>
              <td>{c.division_count > 1 ? `${c.division_count}D${c.splits ? `, ${c.splits.map((p) => `${p}%`).join(" / ")}` : ""}` : ""}</td>
            </tr>
          ))}
        </PrintTable>
      )}
      {f.lines.office.map((l) => <p key={l} className="font-bold">{l}</p>)}
      {f.lines.rules.length > 0 && <section><h2 className="text-[16px]">Payout rules</h2><ul>{f.lines.rules.map((r) => <li key={r}>{r}</li>)}</ul></section>}
      {(e.entry_terms || e.enter_how) && (
        <section>
          <h2 className="text-[16px]">Entry rules</h2>
          {e.enter_how && <p className="whitespace-pre-line">{e.enter_how}</p>}
          {e.entry_terms && <p className="whitespace-pre-line">{e.entry_terms}</p>}
        </section>
      )}
      {f.stalls.length > 0 && (
        <section><h2 className="text-[16px]">Stalls and RV</h2>
          <ul>{f.stalls.map((s) => <li key={s.id}>{s.label}: {money(s.price_cents)}{s.per_night ? " a night" : ""}</li>)}</ul>
        </section>
      )}
      {f.sponsors.length > 0 && <section><h2 className="text-[16px]">Thank you to our sponsors</h2><p>{f.sponsors.map((s) => s.name).join(" · ")}</p></section>}
      <footer className="flex break-inside-avoid flex-wrap items-center gap-4 border-t-4 border-black pt-2">
        {f.published && <QrCode text={f.url} label={`Code that opens the page for ${e.name}`} size={QR_SIZE} />}
        <div className="min-w-0 flex-1">
          {e.contact && <p className="text-[16px] font-bold">Questions: {e.contact}</p>}
          {f.published && <p className="break-all">{f.url}</p>}
        </div>
      </footer>
    </article>
  );
}
