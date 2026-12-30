import { dollars } from "../domain/dollars";
import type { Sum } from "../domain/report";

/** Money in and out, one row for each month, category or horse. */
export function SumTable({ title, first, rows }: { title: string; first: string; rows: Sum[] }) {
  return (
    <section aria-label={title} className="min-w-0">
      <h2 className="mb-2 text-[19px]">{title}</h2>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`${title}, table`}>
        <table className="w-full border-collapse text-[15px]">
          <thead><tr className="border-b border-ink text-left"><th scope="col" className="py-1.5 pr-3">{first}</th><th scope="col" className="pr-3 text-right">In</th><th scope="col" className="text-right">Out</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.key} className="border-b border-line"><th scope="row" className="long-text py-1.5 pr-3 text-left font-normal">{r.label}</th><td className="num pr-3 text-right">{dollars(r.in)}</td><td className="num text-right">{dollars(r.out)}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}
