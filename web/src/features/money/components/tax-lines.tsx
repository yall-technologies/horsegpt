import { dollars } from "../domain/dollars";
import type { TaxTotal } from "../domain/report";

const partsOf = (l: TaxTotal) => l.parts.map((p) => `${p.label} ${dollars(p.cents)}`).join("; ");

/** One side of Schedule F: each line, what is in it and its business amount. */
export function TaxLines({ title, total, lines }: { title: string; total: string; lines: TaxTotal[] }) {
  return (
    <section aria-label={title} className="min-w-0">
      <h2 className="mb-2 text-[19px]">{title}</h2>
      {lines.length === 0 ? <p className="text-muted">Nothing for this year.</p> : (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`${title}, table`}>
          <table className="w-full border-collapse text-[15px]">
            <thead><tr className="border-b border-ink text-left"><th scope="col" className="py-1.5 pr-3">Line</th><th scope="col" className="pr-3">Name</th><th scope="col" className="hidden pr-3 sm:table-cell">What is in it</th><th scope="col" className="text-right">Amount</th></tr></thead>
            <tbody>
              {lines.map((l) => <tr key={l.line} className="border-b border-line align-top"><th scope="row" className="num py-1.5 pr-3 text-left">{l.line}</th><td className="py-1.5 pr-3">{l.name}<span className="long-text block text-muted sm:hidden">{partsOf(l)}</span></td><td className="long-text hidden py-1.5 pr-3 sm:table-cell">{partsOf(l)}</td><td className="num py-1.5 text-right">{dollars(l.cents)}</td></tr>)}
              <tr className="font-semibold"><td colSpan={2} className="py-1.5">{total}</td><td className="hidden sm:table-cell" /><td className="num text-right">{dollars(lines.reduce((n, l) => n + l.cents, 0))}</td></tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
