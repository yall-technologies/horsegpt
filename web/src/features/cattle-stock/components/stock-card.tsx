import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";
import { longDate } from "@/lib/care-dates";
import { animalLine } from "../domain/pick";
import { statusOf } from "../domain/words";
import type { BoardRow } from "./board-rows";

/** One animal on the board: what it is, how much it has run and anything to watch. */
export function StockCard({ row, today }: { row: BoardRow; today: string }) {
  const { animal: a, ready, herdNames } = row;
  // Breeding stock and animals with no use set only show runs once they have some.
  const runs = ready.week > 0 || Boolean(a.use_for && a.use_for !== "breeding");
  return (
    <Link href={`/stock/${a.id}`} className="grid h-full content-start gap-1.5 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
      <span className="flex flex-wrap items-center gap-2">
        <span className="font-bold long-text">Tag {a.tag}</span>
        {(a.status !== "active" || a.status_label) && <Badge>{statusOf(a)}</Badge>}
        {a.for_sale && <Badge tone="gold">For sale</Badge>}
      </span>
      <span className="text-[15px] text-muted long-text">{animalLine(a, today)}</span>
      {(a.weight_lb || herdNames.length > 0) && (
        <span className="text-[15px] text-muted long-text">
          {[a.weight_lb ? `${a.weight_lb.toLocaleString("en-US")} lb` : null, herdNames.length ? `In ${herdNames.join(", ")}` : null].filter(Boolean).join(" · ")}
        </span>
      )}
      {runs && <span className="num text-[15px]">{ready.today} runs today · {ready.week} this week</span>}
      {runs && a.status === "active" && <span className="num text-[15px]">{ready.left} {ready.left === 1 ? "run" : "runs"} left today</span>}
      {ready.holdUntil && (
        <span className="flex items-start gap-1.5 text-[15px] font-semibold text-gold-ink"><Icon name="alert" size={20} className="mt-0.5 shrink-0" />Medicine hold through {longDate(ready.holdUntil)}</span>
      )}
      {ready.warnings.map((w) => (
        <span key={w.text} className={`flex items-start gap-1.5 text-[15px] font-semibold ${w.level === "near" ? "text-gold-ink" : "text-error"}`}>
          <Icon name="alert" size={20} className="mt-0.5 shrink-0" />{w.text}
        </span>
      ))}
    </Link>
  );
}
