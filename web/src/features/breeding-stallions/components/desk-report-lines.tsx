import { Fact } from "@/components/breeding/bits";
import { REPORT_HEADS, type ReportLayout, type ReportLine } from "../domain/breeding-report";

/** One line a mare: stacked on a phone, a table on a wide screen and on paper. */
export function DeskReportLines({ lines, layout }: { lines: ReportLine[]; layout: ReportLayout }) {
  return (
    <>
      <ul className="divide-y divide-line rounded-[16px] border border-line bg-card md:hidden print:hidden">
        {lines.map((line, i) => (
          <li key={i} className="px-4 py-3">
            <dl className="grid grid-cols-2 gap-2">{layout.columns.map((c) => <Fact key={c} label={REPORT_HEADS[c]}>{line[c] || "Not given"}</Fact>)}</dl>
          </li>
        ))}
      </ul>
      <table className="hidden w-full border-collapse text-left text-[14px] md:table print:table">
        <thead><tr>{layout.columns.map((c) => <th key={c} scope="col" className="border-b border-line p-2 align-bottom">{REPORT_HEADS[c]}</th>)}</tr></thead>
        <tbody>{lines.map((line, i) => <tr key={i}>{layout.columns.map((c) => <td key={c} className="long-text num border-b border-line p-2 align-top">{line[c]}</td>)}</tr>)}</tbody>
      </table>
    </>
  );
}
