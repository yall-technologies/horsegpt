import type { ReactNode } from "react";
import { getTz } from "@core/config/tz";
import { longDate, monthTitle, todayIn } from "@/lib/care-dates";
import { ASSET_KINDS, byMonth, dollars, lastMonths, netWorth, sumOf, SumTable, WorthTotals, type Asset, type Book } from "@features/money";
import { bookAssets, bookTotals } from "@features/money/server";
import { YEAR_MONTHS } from "../config/limits";
import { lossChoices } from "../data/choices";
import { loansOf } from "../data/loans";
import { lossesOf, lossHorses } from "../data/losses";
import { placesOf, resultsOf, stockOf } from "../data/packet";
import type { PartKey } from "../domain/application";
import { nameOf } from "../domain/choices";
import { EVERY, nextOf, totalOf } from "../domain/loan";
import { worthOf } from "../domain/loss";
import { amount, Own } from "./facts";

const YM = 7;
const Lost = () => <p role="alert" className="font-semibold">This part didn&apos;t load. Reload the page before you print.</p>;
const None = () => <p>Nothing listed.</p>;
const Part = ({ title, children }: { title: string; children: ReactNode }) => <section aria-label={title} className="grid gap-2"><h3 className="text-[18px]">{title}</h3>{children}</section>;
const Line = ({ left, right, under }: { left: ReactNode; right?: ReactNode; under?: ReactNode }) => (
  <li className="border-b border-line py-1.5"><p className="flex flex-wrap justify-between gap-x-3"><span className="long-text min-w-0">{left}</span>{right}</p>{under && <p className="long-text text-[14.5px] text-muted">{under}</p>}</li>
);
const Assets = ({ rows }: { rows: Asset[] }) => (rows.length ? <ul>{rows.map((a) => <Line key={a.id} left={<><Own>{a.name}</Own> <span className="text-muted">{ASSET_KINDS[a.kind]}</span></>} right={amount(a.cents)} />)}</ul> : <None />);

async function Owns({ book }: { book: Book }) {
  const r = await bookAssets(book);
  return <Part title="What is owned and owed">{r.state !== "ok" ? <Lost /> : <><WorthTotals {...netWorth(r.rows)} /><h4 className="font-semibold">What is owned</h4><Assets rows={r.rows.filter((a) => a.side === "own")} /><h4 className="font-semibold">What is owed</h4><Assets rows={r.rows.filter((a) => a.side === "owe")} /></>}</Part>;
}
async function Year({ book }: { book: Book }) {
  const today = todayIn(await getTz()), r = await bookTotals(book, `${lastMonths(today.slice(0, YM), YEAR_MONTHS)[0]}-01`, today);
  if (r.state !== "ok") return <Part title="Money in and out"><Lost /></Part>;
  return <SumTable title="Money in and out, last twelve months" first="Month" rows={[...byMonth(r.rows).map((m) => ({ ...m, label: monthTitle(`${m.key}-01`) })), { key: "all", label: "Twelve months", in: sumOf(r.rows, "in"), out: sumOf(r.rows, "out") }]} />;
}
async function Stock({ book }: { book: Book }) {
  const r = await stockOf(book);
  return <Part title="Horses">{r.failed ? <Lost /> : r.rows.length ? <><p><span>Horses owned:</span> <span className="num">{r.rows.length}</span></p><ul>{r.rows.map((h) => <Line key={h.id} left={<Own>{h.name}</Own>} right={<span data-no-translate>{[h.breed, h.sex, h.year].filter(Boolean).join(", ")}</span>} />)}</ul></> : <None />}</Part>;
}
async function Land({ book }: { book: Book }) {
  const [a, p] = await Promise.all([bookAssets(book), placesOf(book)]), owned = a.rows.filter((x) => x.kind === "land" || x.kind === "building");
  if (a.state !== "ok" || p.failed) return <Part title="Land and buildings"><Lost /></Part>;
  return <Part title="Land and buildings">{owned.length + p.names.length === 0 ? <None /> : <ul>{owned.map((x) => <Line key={x.id} left={<Own>{x.name}</Own>} right={amount(x.cents)} />)}{p.names.map((n) => <Line key={n} left={<Own>{n}</Own>} />)}</ul>}</Part>;
}
async function Losses({ book }: { book: Book }) {
  const [r, { kinds, causes }, names] = await Promise.all([lossesOf(book), lossChoices(), lossHorses(book)]);
  if (r.state !== "ok") return <Part title="Losses"><Lost /></Part>;
  return (
    <Part title="Losses">{r.rows.length === 0 ? <None /> : <><ul>{r.rows.map((l) => (
      <Line key={l.id} left={<><span className="num">{longDate(l.day)}</span> <span>{nameOf(kinds, l.kind)}</span>, <span>{nameOf(causes, l.cause)}</span></>} right={amount(l.worthCents)}
        under={<><Own>{[l.what, l.horseId && names.get(l.horseId), l.place, l.witness].filter(Boolean).join(". ")}</Own>{l.howMany !== null && <span className="block"><span>How many:</span> <span className="num">{l.howMany}</span></span>}</>} />
    ))}</ul><p className="flex justify-between gap-3 font-semibold"><span>Total</span>{amount(worthOf(r.rows))}</p></>}</Part>
  );
}
async function Loans({ book }: { book: Book }) {
  const r = await loansOf(book), open = r.rows.filter((l) => l.owedCents > 0);
  return (
    <Part title="Loans being paid back">{r.state !== "ok" ? <Lost /> : open.length === 0 ? <None /> : <ul>{open.map((l) => {
      const next = nextOf(l);
      return <Line key={l.id} left={<Own>{[l.name, l.lender].filter(Boolean).join(", ")}</Own>} right={amount(l.owedCents)} under={next && <><span className="num">{dollars(totalOf(next))}</span> <span>{EVERY[l.every]}</span>, <span className="num">{l.ratePct}%</span></>} />;
    })}</ul>}</Part>
  );
}
async function Results({ book }: { book: Book }) {
  const r = await resultsOf(book);
  return <Part title="Show results">{r.failed ? <Lost /> : r.rows.length ? <ul>{r.rows.map((x) => <Line key={x.id} left={<Own>{[x.horse, x.event].join(", ")}</Own>} right={<span className="num">{[x.day && longDate(x.day), x.place && `#${x.place}`].filter(Boolean).join("  ")}</span>} />)}</ul> : <None />}</Part>;
}
const SHOW = { owns: Owns, year: Year, stock: Stock, land: Land, losses: Losses, loans: Loans, results: Results } as const satisfies Record<PartKey, (p: { book: Book }) => Promise<ReactNode>>;

/** The records a packet shows, read fresh from the member's own books each time. */
export function PacketParts({ book, parts }: { book: Book; parts: PartKey[] }) {
  return <>{parts.map((k) => { const Show = SHOW[k]; return <Show key={k} book={book} />; })}</>;
}
