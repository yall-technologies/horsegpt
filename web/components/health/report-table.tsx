import { plainDates } from "@/lib/care-report";

type Table = { label: string; columns: string[]; rows: string[][] };

/** One section of a care report: a table on paper and wide screens, one short card a row on a phone. */
export function ReportTable({ table }: { table: Table }) {
  return (
    <table role="table" aria-label={table.label} className="w-full border-collapse text-[15px] max-sm:block">
      <thead role="rowgroup" className="max-sm:sr-only">
        <tr role="row" className="border-b border-ink text-left">{table.columns.map((c) => <th key={c} role="columnheader" scope="col" className="py-1.5 pr-3">{c}</th>)}</tr>
      </thead>
      <tbody role="rowgroup" className="max-sm:block">{table.rows.map((row, i) => (
        <tr key={i} role="row" className="border-b border-line align-top max-sm:block max-sm:py-2">{table.columns.map((c, j) => (
          <td key={c} role="cell" className={`long-text py-1.5 pr-3 max-sm:flex max-sm:gap-2 max-sm:py-0.5 ${j === 0 ? "num sm:whitespace-nowrap max-sm:font-semibold" : ""} ${row[j] ? "" : "max-sm:hidden"}`}>
            {j > 0 && <span aria-hidden className="w-28 shrink-0 text-muted sm:hidden">{c}</span>}
            <span className="min-w-0">{plainDates(row[j] ?? "")}</span>
          </td>))}
        </tr>))}
      </tbody>
    </table>
  );
}
