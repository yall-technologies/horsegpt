import { dollars } from "@features/money";
import { longDate } from "@/lib/care-dates";
import { totalOf, type Payment } from "../domain/loan";

/** A loan's payments, one row each: its day, what it is, how much of it is interest and what is left after it. */
export function PaymentTable({ title, rows }: { title: string; rows: Payment[] }) {
  const head = "py-1.5 pl-3 text-right";
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`${title}, table`}>
      <table className="w-full border-collapse text-[15px]">
        <thead><tr className="border-b border-ink"><th scope="col" className="py-1.5 text-left">Day</th><th scope="col" className={head}>Payment</th><th scope="col" className={head}>Interest</th><th scope="col" className={head}>Left after it</th></tr></thead>
        <tbody>{rows.map((p) => (
          <tr key={p.id} className="border-b border-line">
            <th scope="row" className="num min-w-28 py-2 text-left font-normal">{longDate(p.dueOn)}{p.paidOn && <span className="block text-muted"><span>Paid</span> <span className="num">{longDate(p.paidOn)}</span></span>}</th>
            <td className="num pl-3 text-right">{dollars(totalOf(p))}</td><td className="num pl-3 text-right">{dollars(p.interestCents)}</td><td className="num pl-3 text-right">{dollars(p.leftCents)}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
