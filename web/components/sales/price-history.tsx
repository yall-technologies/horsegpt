import Link from "next/link";
import type { PriceStat } from "@/lib/data/sales";
import type { RegistryLoaded } from "@/lib/registry-read";
import { money } from "@/lib/sales/format";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";

// Price history for the sire searched: offspring sold at auction by year (horsegpt_sale_price_stats).
export function PriceHistory({ sire, stats, priceLink = true, note = "From the published sale results below. Each year's figures stay in that sale's currency." }: { sire: string; stats: RegistryLoaded<PriceStat>; priceLink?: boolean; note?: string }) {
  if (stats.state === "error") return <ErrorState title="The price history didn't load" body="The sale results below still work. Try again in a minute." />;
  if (stats.state !== "ok" || !stats.rows.length) return null;
  const sold = stats.rows.reduce((s, x) => s + x.sold, 0);
  const rno = stats.rows.reduce((s, x) => s + x.rno, 0);
  return (
    <Card className="grid gap-3">
      <div>
        <h2 className="text-[19px]">Price history: offspring of {sire.toUpperCase()}</h2>
        <p className="text-[15px] text-muted num">{sold} sold and {rno} not sold at auction on record. {priceLink && <Link href={`/sales/price?sire=${encodeURIComponent(sire)}`}>Price a prospect by this sire</Link>}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[15px]">
          <caption className="sr-only">Offspring of {sire} sold at auction, by year</caption>
          <thead className="border-b border-line text-[14px] text-muted">
            <tr><th scope="col" className="py-2 pr-3 font-semibold">Year</th><th scope="col" className="py-2 pr-3 text-right font-semibold">Sold</th><th scope="col" className="py-2 pr-3 text-right font-semibold">RNA</th><th scope="col" className="py-2 pr-3 text-right font-semibold">Median</th><th scope="col" className="py-2 text-right font-semibold">Top</th></tr>
          </thead>
          <tbody className="divide-y divide-line num">
            {stats.rows.map((y) => (
              <tr key={`${y.year}-${y.currency}`}>
                <th scope="row" className="py-2 pr-3 font-semibold">{y.year}</th>
                <td className="py-2 pr-3 text-right">{y.sold}</td>
                <td className="py-2 pr-3 text-right">{y.rno}</td>
                <td className="py-2 pr-3 text-right">{y.median_price != null ? money(y.median_price, y.currency) : "–"}</td>
                <td className="py-2 text-right">{y.top_price != null ? money(y.top_price, y.currency) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[14px] text-muted">{note}</p>
    </Card>
  );
}
