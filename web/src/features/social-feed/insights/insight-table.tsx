// A plain numbers table for insight screens (W39): a caption, column heads, rows and a totals row.
export function InsightTable({ caption, heads, rows, totals }: { caption: string; heads: string[]; rows: (string | number)[][]; totals?: (string | number)[] }) {
  return (
    <div className="overflow-x-auto rounded-[16px] border border-line bg-card">
      <table className="w-full text-left text-[15px]">
        <caption className="sr-only">{caption}</caption>
        <thead><tr>{heads.map((h, i) => <th key={h} scope="col" className={`px-3 py-2 font-semibold ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, j) => <tr key={j} className="border-t border-line">{r.map((c, i) => <td key={i} className={`px-3 py-2 ${i ? "num text-right" : "long-text"}`}>{c}</td>)}</tr>)}</tbody>
        {totals && <tfoot><tr className="border-t-2 border-line font-semibold">{totals.map((c, i) => <td key={i} className={`px-3 py-2 ${i ? "num text-right" : ""}`}>{c}</td>)}</tr></tfoot>}
      </table>
    </div>
  );
}
