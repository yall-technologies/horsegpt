import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { cx } from "@core/ui/cx";
import type { Line } from "../domain/league";

/** The places in a league. */
export function TableLines({ lines }: { lines: Line[] }) {
  return (
    <ol className="grid gap-2" aria-label="League table">
      {lines.map((r) => (
        <li key={r.id} className={cx("flex items-center gap-3 rounded-[14px] border px-4 py-3", r.isMe ? "border-teal bg-teal-soft" : "border-line bg-card")}>
          <span className="w-8 shrink-0 text-center text-lg font-bold num" aria-label={`Place ${r.place}`}>{r.place}</span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              {r.handle && !r.isMe ? <Link href={`/members/${r.handle}`} className="inline-flex min-h-12 items-center font-semibold underline long-text">{r.name}</Link> : <span className="font-semibold long-text">{r.name}</span>}
              {r.isMe && <Badge tone="teal">You</Badge>}
            </span>
            <span className="block text-[14px] text-muted">{r.note}</span>
          </span>
          <span className="shrink-0 text-right text-lg font-bold num">{r.points} {r.points === 1 ? "point" : "points"}</span>
        </li>
      ))}
    </ol>
  );
}
