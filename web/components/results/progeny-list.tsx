import Link from "next/link";
import { RunCountText } from "@/components/entities/run-count";
import { placeLabel } from "@/lib/data/results-read";
import type { CountedProgeny } from "@/lib/data/progeny";
import { classResults } from "@/lib/run-words";
import { count, day, historyHref, usd } from "./format";

// A sire's offspring with published results (one row per offspring and source), each linking to its full history.
export function ProgenyList({ rows, money, sire, hideSireLink }: { rows: CountedProgeny[]; money: number; sire: string; hideSireLink?: boolean }) {
  return (
    <div className="grid gap-2">
      <p className="text-[15.5px] num">{count(rows.length)} offspring of <strong>{sire.toUpperCase()}</strong> with published results · {usd(money)} counted.{hideSireLink ? null : <> <Link href={`/sires/${encodeURIComponent(sire)}`} className="underline">Sire page</Link></>}</p>
      <ol className="divide-y divide-line rounded-[16px] border border-line bg-card">
        {rows.slice(0, 100).map((p) => (
          <li key={`${p.src}-${p.ref}`}>
            <Link href={historyHref("horse", p.src, p.ref, p.horse)} className="flex min-h-14 flex-wrap items-center gap-x-3 px-4 py-2.5 text-ink no-underline hover:bg-side md:px-5">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold underline long-text">{p.horse}</span>
                <span className="block text-[14.5px] text-muted">{[p.discipline, p.dam ? `out of ${p.dam}` : null, p.best_place ? `best ${placeLabel(String(p.best_place))}` : null, p.last_date ? `last ${day(p.last_date)}` : null].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="text-right"><span className="block font-bold num">{p.money ? usd(p.money) : "No checks"}</span><span className="block text-[14px] text-muted num">{p.src === "barrel" && !p.both ? classResults(p.results) : <RunCountText results={p.results} both={p.both} />}</span></span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
