import Link from "next/link";
import { longDate, shortDate } from "@/lib/care-dates";
import { dollars, facts } from "@core/forms/show";
import { Badge } from "@core/ui";
import { PRINT } from "../config/limits";
import type { Statement } from "../domain/types";
import { CARD, linkClass } from "./counter-frame";
import { PrintButton } from "./print-button";

const Row = ({ label, cents, strong }: { label: string; cents: number; strong?: boolean }) => <div className={strong ? "flex justify-between gap-3 text-[18px] font-bold" : "flex justify-between gap-3"}><dt>{label}</dt><dd className="num">{dollars(cents)}</dd></div>;

export function StatementList({ rows, base, today }: { rows: Statement[]; base: string; today: string }) {
  if (!rows.length) return <p className="text-muted">No statements yet.</p>;
  return (
    <ul aria-label="Statements" className="grid gap-2">
      {rows.map((s) => {
        const owed = Number(s.owed_cents), late = owed > 0 && s.due_on !== null && s.due_on < today;
        return (
          <li key={s.id} className={CARD}>
            <div className="flex flex-wrap items-center gap-2"><Link href={`${base}?statement=${s.id}`} className={`${linkClass} min-w-0 flex-1`}>{facts("Statement", s.number)}</Link><Badge tone={late ? "warn" : owed > 0 ? "teal" : "ok"}>{s.status === "void" ? "Taken back" : late ? "Late" : owed > 0 ? "Open" : "Paid"}</Badge></div>
            <p className="text-[15px] text-muted">{facts(s.issued_on && shortDate(s.issued_on, today), dollars(s.total_cents), owed > 0 && `${dollars(owed)} still to pay`, owed > 0 && s.due_on && `due ${shortDate(s.due_on, today)}`)}</p>
          </li>
        );
      })}
    </ul>
  );
}
/** One statement as a sheet of paper, for the store or the buyer. */
export function StatementPaper({ s, shop, name, address, pay, back }: { s: Statement; shop: string; name: string; address: string | null; pay: string | null; back: string }) {
  const total = Number(s.total_cents), owed = Number(s.owed_cents);
  return (
    <div className="grid min-w-0 gap-4">
      <style>{PRINT}</style>
      <div className="no-print flex flex-wrap items-center gap-3"><Link href={back} className={linkClass}>Back to the account</Link><PrintButton /></div>
      <article aria-label="Statement" className="paper grid gap-4 rounded-[12px] border border-line bg-card p-5">
        <header className="flex flex-wrap justify-between gap-3">
          <div className="min-w-0"><p className="text-[20px] font-bold long-text" data-no-translate>{shop}</p><p>{facts("Statement", s.number)}</p></div>
          <div><p>{s.issued_on && <><span>Made</span> {longDate(s.issued_on)}</>}</p><p className="font-semibold">{s.due_on && <><span>Due</span> {longDate(s.due_on)}</>}</p></div>
        </header>
        <div data-no-translate><p className="font-semibold long-text">{name}</p>{address && <p className="whitespace-pre-line long-text">{address}</p>}</div>
        <ul className="grid gap-1 border-y border-line py-3">{s.lines.map((l, i) => <li key={i} className="flex justify-between gap-3"><span className="min-w-0 long-text">{l.what}</span><span className="num">{dollars(l.cents)}</span></li>)}</ul>
        <dl className="grid gap-1"><Row label="Total" cents={total} />{owed < total && <Row label="Paid so far" cents={total - owed} />}<Row label="To pay" cents={owed} strong /></dl>
        {pay && owed > 0 && <p className="whitespace-pre-line long-text"><span className="font-semibold">How to pay:</span> {pay}</p>}
      </article>
    </div>
  );
}
