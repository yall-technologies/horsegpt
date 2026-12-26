import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { longDate } from "@/lib/care-dates";
import { inBook, type Book } from "../domain/book";
import { dollars } from "../domain/dollars";
import { canEdit, type Line } from "../domain/line";

const FROM: Record<string, string> = { money_bills: "From a bill", tradingpost_orders: "From the Marketplace", invoice_payments: "From an invoice", entries: "From a show entry", learn_purchases: "From Learn", event_ticket_orders: "From event tickets" };

/** One line of money in or out, the same on the overview and the full list. */
export function LineRow({ line: l, book, names, receipt, fromCare }: { line: Line; book: Book; names: Map<string, string>; receipt?: string; fromCare?: boolean }) {
  const who = l.parts.length > 1 ? l.parts.map((p) => `${names.get(p.animalId) ?? "Horse"} ${dollars(p.cents)}`).join(", ") : l.parts[0] ? names.get(l.parts[0].animalId) ?? "A horse" : "Barn-wide";
  const title = `${l.category}${l.who && l.who !== l.category ? `: ${l.who}` : ""}`;
  const about = `${l.category} ${dollars(l.cents)} on ${longDate(l.day)}`;
  const source = l.table === "invoice_payments" ? "From an invoice" : l.source ? FROM[l.source] : undefined;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-3">
      <span className="num min-w-0 flex-1 text-muted md:w-28 md:flex-none">{longDate(l.day)}</span>
      <span className="order-last min-w-0 basis-full md:order-none md:basis-0 md:flex-1">
        <span className="long-text block font-semibold">{title}</span>
        <span className="long-text block text-[14.5px] text-muted">{who}{l.notes ? ` · ${l.notes}` : ""}</span>
      </span>
      {l.parts.length > 1 && <Badge tone="teal">Split</Badge>}
      {fromCare && <Badge>From a care record</Badge>}
      {source && <Badge>{source}</Badge>}
      {l.locked && <Badge tone="warn">Month closed</Badge>}
      <span className="num text-[18px] font-semibold"><span className="mr-1 text-[13px] font-semibold text-muted">{l.direction === "in" ? "In" : "Out"}</span>{dollars(l.cents)}</span>
      {receipt ? <a href={receipt} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center font-semibold">View receipt<span className="sr-only"> for {about}</span></a> : l.receiptPath ? <Badge>Receipt saved</Badge> : null}
      {book.canChange && canEdit(l) && <Link href={inBook(`/money/list/${l.table}/${l.id}`, book)} className="inline-flex min-h-12 min-w-12 items-center font-semibold">Change<span className="sr-only"> {about}</span></Link>}
    </li>
  );
}
