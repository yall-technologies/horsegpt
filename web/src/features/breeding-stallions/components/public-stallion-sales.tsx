import Link from "next/link";
import { PriceStats } from "@/components/stallions/bits";
import type { StallionPage } from "@/lib/data/stallions";
import { ErrorState } from "@core/ui/error-state";

export function PublicStallionSales({ s }: { s: StallionPage }) {
  return (
    <section aria-labelledby="sale-h" className="grid gap-3">
      <h2 id="sale-h">Offspring at auction</h2>
      {s.statsState === "error" ? <ErrorState title="Sale prices can't be read right now" body="Try again in a minute." />
        : !s.stats.some((x) => x.sold) ? <p className="rounded-[14px] border border-line bg-card px-4 py-3 text-muted">No offspring sale results on file{s.statsState === "missing" ? " yet: this part isn't switched on" : ""}.</p>
        : <PriceStats rows={s.stats} caption="Sale prices of his foals by sale year, from public sale results." />}
      {s.stats.some((x) => x.sold) && <p className="-mt-1 text-[15px]"><Link href={`/sales?sire=${encodeURIComponent(s.name)}`}>See each sale result and its source</Link></p>}
    </section>
  );
}
