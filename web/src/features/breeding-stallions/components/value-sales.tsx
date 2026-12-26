import type { PriceStat } from "@/lib/data/stallions";

const HEADS = ["Year", "Sold", "Median", "Average", "Top"];

const price = (n: number | null, currency: string | null) =>
  n == null ? "Not listed" : n.toLocaleString("en-US", { style: "currency", currency: currency || "USD", maximumFractionDigits: 0 });

export function ValueSales({ rows }: { rows: PriceStat[] }) {
  return (
    <div className="overflow-x-auto rounded-[14px] border border-line" tabIndex={0} role="region" aria-label="Foals' sale prices by year">
      <table className="w-full min-w-[440px] border-collapse text-left text-[15px]">
        <thead className="bg-side"><tr>{HEADS.map((h) => <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.year}-${r.currency}`} className="border-t border-line">
              <th scope="row" className="px-3 py-2 font-semibold num">{r.year}</th>
              <td className="px-3 py-2 num">{r.sold}</td>
              <td className="px-3 py-2 num">{price(r.median_price, r.currency)}</td>
              <td className="px-3 py-2 num">{price(r.avg_price, r.currency)}</td>
              <td className="px-3 py-2 num">{price(r.top_price, r.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
