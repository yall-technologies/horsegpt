import { Fact } from "@/components/breeding/bits";
import { money } from "@/lib/data/breeding";
import type { SeasonSum } from "../domain/season-sum";

const pct = (n: number | null) => (n == null ? "Not known yet" : `${n}%`);

export function DeskReportSum({ sum }: { sum: SeasonSum }) {
  const facts = [
    ["Booked", sum.booked], ["Bred", sum.bred], ["In foal now", sum.inFoal], ["Open", sum.open], ["Losses", sum.lost], ["Foaled", sum.foaled],
    ["Took, of mares checked", pct(sum.tookPct)], ["Live foals, of mares finished", pct(sum.liveFoalPct)], ["Fees still owed", money(sum.owedCents)], ["Fees paid", money(sum.paidCents)],
  ] as const;
  return (
    <dl className="grid grid-cols-2 gap-3 rounded-[16px] border border-line bg-card p-4 md:grid-cols-5 md:p-5">
      {facts.map(([label, value]) => <Fact key={label} label={label}><span className="num">{value}</span></Fact>)}
    </dl>
  );
}
