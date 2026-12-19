import { isRepeat, usd } from "./format";

// Money for one result. A WPRA repeat row says "counted once" (its money is on the wpra.com row), never $0.
export function MoneyCell({ money, source }: { money: number | null; source: string | null }) {
  if (isRepeat(money, source)) return <span className="text-[14.5px] text-muted" title="This run is listed by two WPRA sources. Its money is counted once, on the other listing.">counted once</span>;
  if (money == null || money === 0) return <span className="text-[14.5px] text-muted">No check</span>;
  return <span className="font-bold num">{usd(money)}</span>;
}
