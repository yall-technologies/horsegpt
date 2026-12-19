import Link from "next/link";
import { Badge } from "@core/ui/badge";
import type { LiveEvent } from "../data/home-read";
import { count } from "./format";

// Live now (RP-066): events posting placings right now, most-watched first. Each opens its live board.
export function LiveNowRow({ rows }: { rows: LiveEvent[] }) {
  if (!rows.length) return null;
  return (
    <section aria-label="Live now" className="grid gap-2">
      <h2 className="text-[19px]">Live now</h2>
      <ul className="flex snap-x gap-3 overflow-x-auto pb-1">
        {rows.map((e) => (
          <li key={e.event_id} className="min-w-[240px] snap-start">
            <Link href={`/results/live/${e.event_id}`} className="grid min-h-12 gap-1 rounded-[16px] border border-line bg-card p-4">
              <span className="font-semibold">{e.event_name}</span>
              <span className="text-[14.5px] text-muted">{[e.city, `${count(e.lines)} placings`, e.watchers ? `${count(e.watchers)} watching` : null].filter(Boolean).join(" · ")}</span>
              {e.unofficial ? <Badge tone="warn">Unofficial lines posting</Badge> : <Badge tone="ok">Official</Badge>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
