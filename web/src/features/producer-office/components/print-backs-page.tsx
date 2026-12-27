import type { Metadata } from "next";
import Link from "next/link";
import { eventEntries } from "@/lib/data/producer";
import { officeForPrint } from "../data/print-read";
import { PAPER, backNumberSize, backNumbers, pages, paperKey, perSheet, type PaperKey } from "../domain/print-labels";
import { PrintShell } from "./print-shell";

export const printBacksMetadata: Metadata = { title: "Back numbers" };

// The number's height in pixels at most, and the name's size, for each paper by how many go on a sheet.
type Sizes = { numberPx: number; name: string };
const SMALLEST: Sizes = { numberPx: 56, name: "text-[11px]" };
const SIZE: Record<PaperKey, Record<number, Sizes>> = {
  letter: { 1: { numberPx: 220, name: "text-[32px]" }, 2: { numberPx: 170, name: "text-[26px]" }, 4: { numberPx: 110, name: "text-[20px]" } },
  label4x6: { 1: { numberPx: 130, name: "text-[20px]" } },
  labelSmall: { 1: SMALLEST },
};
const SHEET: Record<PaperKey, string> = { letter: "print:h-[10in]", label4x6: "print:h-[5.6in]", labelSmall: "print:h-[1.1in]" };
const COLS: Record<number, string> = { 1: "grid-cols-1", 2: "grid-cols-1 grid-rows-2", 4: "grid-cols-2 grid-rows-2" };

export async function PrintBacksPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ size?: string; per?: string }> }) {
  const [{ eventId }, sp] = await Promise.all([params, searchParams]);
  const { event: e } = await officeForPrint(eventId);
  const entries = await eventEntries(e.id);
  const paper = paperKey(sp.size);
  const per = perSheet(paper, sp.per);
  const list = backNumbers(entries.rows);
  const { numberPx, name } = SIZE[paper][per] ?? SMALLEST;
  const pick = (size: PaperKey, n: number, text: string) => (
    <Link key={`${size}-${n}`} href={`/print/backs/${e.id}?size=${size}&per=${n}`} aria-current={size === paper && n === per ? "true" : undefined}
      className="inline-flex min-h-11 items-center underline aria-[current=true]:font-bold">{text}</Link>
  );
  return (
    <PrintShell back={`/producer/events/${e.id}`} paper={paper}
      options={<nav aria-label="Paper size" className="flex flex-wrap gap-x-4">
        {PAPER.letter.per.map((n) => pick("letter", n, `${PAPER.letter.name}, ${n} per sheet`))}
        {pick("label4x6", 1, PAPER.label4x6.name)}
        {pick("labelSmall", 1, PAPER.labelSmall.name)}
      </nav>}>
      <h1 className="print:hidden">{e.name}: back numbers</h1>
      {entries.state !== "ok" ? <p>The entries couldn&apos;t be read. Try again in a minute.</p>
        : !list.length ? <p>No back numbers yet. Give back numbers first, then print.</p>
        : pages(list, per).map((sheet) => (
          <section key={sheet[0]?.number} className={`grid ${COLS[per]} ${SHEET[paper]} overflow-hidden break-after-page last:break-after-auto`}>
            {sheet.map((n) => (
              <div key={n.number} className="@container grid content-center justify-items-center border border-black pb-1 text-center leading-none print:border-0">
                <p data-testid="back-number" className="whitespace-nowrap font-bold" style={{ fontSize: backNumberSize(numberPx, n.number) }}>{n.number}</p>
                <p className={`max-w-full break-words ${name}`}>{n.rider}</p>
              </div>
            ))}
          </section>
        ))}
    </PrintShell>
  );
}
