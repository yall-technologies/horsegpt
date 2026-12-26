import { priceText } from "@/lib/booking-core";
import type { Quote, QuoteLine } from "../domain/types";
import { dayText } from "../domain/words";

export function QuoteLines({ lines, total }: { lines: QuoteLine[]; total: number }) {
  return (
    <table className="w-full text-[15.5px]">
      <caption className="sr-only">What the price is made of</caption>
      <tbody>{lines.map((l, i) => <tr key={i} className="border-b border-line"><td className="py-1.5 pr-2 long-text">{l.what}{l.qty > 1 ? ` × ${l.qty}` : ""}</td><td className="num py-1.5 text-right">{priceText(l.cents * l.qty)}</td></tr>)}</tbody>
      <tfoot><tr><th scope="row" className="py-2 text-left">Total</th><td className="num py-2 text-right text-[19px] font-bold">{priceText(total)}</td></tr></tfoot>
    </table>
  );
}
export function QuoteBody({ q }: { q: Quote }) {
  return (
    <div className="grid gap-2">
      <QuoteLines lines={q.lines} total={q.total_cents} />
      {q.note && <p className="whitespace-pre-wrap long-text">{q.note}</p>}
      <p className="text-[14.5px] text-muted">{[q.when_text && `When: ${q.when_text}`, `Good through ${dayText(q.good_until)}`].filter(Boolean).join(" · ")}</p>
    </div>
  );
}
