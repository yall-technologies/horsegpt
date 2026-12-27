import "server-only";
import { PrintButton } from "@/components/riding/print-button";
import { longDate, monthTitle, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { liveText } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { Button } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { MONTHS_IN_YEAR, YMD } from "../config/money-limits";
import { bookAssets } from "../data/assets";
import { pickBook } from "../data/books";
import { REPEATS, repeatingBills } from "../data/packet-bills";
import { bookTotals } from "../data/totals";
import { ASSET_KINDS, netWorth } from "../domain/assets";
import type { Book } from "../domain/book";
import { dollars } from "../domain/dollars";
import { PACKET_PARTS, pickedParts, type PacketPart } from "../domain/packet-parts";
import { byMonth, lastMonths, sumOf } from "../domain/report";
import { MoneyFrame } from "./money-frame";
import { PrintArea } from "./print-area";
import { SumTable } from "./sum-table";
import { WorthTotals } from "./worth-totals";

type Params = { book?: string; pick?: string; part?: string | string[] };

async function Packet({ book, parts }: { book: Book; parts: Set<PacketPart> }) {
  const [tz, note] = await Promise.all([getTz(), liveText("money_tax_note")]);
  const today = todayIn(tz);
  const from = `${lastMonths(today.slice(0, YMD.month), MONTHS_IN_YEAR)[0]}-01`;
  const [assets, totals, bills] = await Promise.all([bookAssets(book), bookTotals(book, from, today), repeatingBills(book)]);
  if (assets.state !== "ok" || totals.state !== "ok" || bills.state !== "ok") return <ErrorState title="The packet didn't load." body="Reload the page to try again." />;
  return (
    <>
      <header><h2 className="text-[21px]">{book.name}</h2><p className="text-muted">{longDate(today)}</p><p className="text-muted">Values are the figures the owner typed.</p></header>
      <WorthTotals {...netWorth(assets.rows)} />
      {parts.has("list") && (["own", "owe"] as const).map((side) => (
        <section key={side} aria-label={side === "own" ? "What is owned" : "What is owed"}>
          <h2 className="mb-2 text-[19px]">{side === "own" ? "What is owned" : "What is owed"}</h2>
          {assets.rows.every((a) => a.side !== side) ? <p>Nothing listed.</p> : (
            <ul>{assets.rows.filter((a) => a.side === side).map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-x-3 border-b border-line py-1.5">
                <span className="long-text min-w-0">{a.name} <span className="text-muted">({ASSET_KINDS[a.kind]})</span></span>
                <span className="num">{dollars(a.cents)}</span>
                {a.paymentCents !== null && <span className="basis-full text-[14.5px] text-muted">{dollars(a.paymentCents)} a month{a.ratePct !== null ? `, ${a.ratePct}% interest` : ""}</span>}
              </li>
            ))}</ul>
          )}
        </section>
      ))}
      {parts.has("year") && (
        <SumTable title="Money in and out, last twelve months" first="Month" rows={[
          ...byMonth(totals.rows).map((r) => ({ ...r, label: monthTitle(`${r.key}-01`) })),
          { key: "all", label: "Twelve months", in: sumOf(totals.rows, "in"), out: sumOf(totals.rows, "out") },
        ]} />
      )}
      {parts.has("bills") && (
        <section aria-labelledby="p-bills">
          <h2 id="p-bills" className="mb-2 text-[19px]">Bills that repeat</h2>
          {bills.rows.length === 0 ? <p>None listed.</p> : (
            <ul>{bills.rows.map((b) => (
              <li key={b.id} className="flex flex-wrap justify-between gap-x-3 border-b border-line py-1.5">
                <span className="long-text min-w-0">{b.payee} <span className="text-muted">({REPEATS[b.repeats]})</span></span>
                <span className="num">{dollars(b.cents)}</span>
              </li>
            ))}</ul>
          )}
        </section>
      )}
      <p role="note" className="rounded-[12px] border border-gold-line bg-gold-soft px-4 py-3">{note}</p>
    </>
  );
}

export async function PacketPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const [{ book, books }, on] = await Promise.all([pickBook(sp.book), readLiveFlag("money_lender_packet")]);
  const parts = pickedParts(sp.pick, sp.part);
  return (
    <MoneyFrame title="Lender packet" section="more" path="/money/worth/packet" book={book} books={books}>
      {!on ? <p>The lender packet is switched off.</p>
        : !book.canChange ? <p>Only the person who keeps these books can print this.</p> : (
          <PrintArea>
            <form method="get" action="/money/worth/packet" aria-label="What goes in" className="no-print grid justify-items-start gap-2">
              <input type="hidden" name="pick" value="1" />
              {book.key !== "me" && <input type="hidden" name="book" value={book.key} />}
              <fieldset><legend className="mb-1 font-semibold">What goes in</legend>
                {Object.entries(PACKET_PARTS).map(([k, label]) => (
                  <label key={k} className="flex min-h-12 items-center gap-3"><input type="checkbox" name="part" value={k} defaultChecked={parts.has(k as PacketPart)} className="h-6 w-6 accent-[#095751]" /><span>{label}</span></label>
                ))}
              </fieldset>
              <div className="flex flex-wrap gap-3"><Button type="submit">Show these</Button><PrintButton /></div>
            </form>
            <Packet key={[...parts].join()} book={book} parts={parts} />
          </PrintArea>
        )}
    </MoneyFrame>
  );
}
