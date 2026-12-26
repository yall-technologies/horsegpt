import Link from "next/link";
import type { Placing } from "@/lib/data/results-read";
import { placeLabel } from "@/lib/data/results-read";
import { timeOrScore } from "@/components/results/format";
import { favoritesAt } from "../data/members";
import { SHOWN_NEW } from "../config/limits";
import { runHref, runKey, runName } from "../domain/run-key";

/** Run of the show, as members picked it. Shown once somebody has. */
export async function ShowFavorites({ src, refId, lines }: { src: string; refId: string; lines: Placing[] }) {
  const picks = await favoritesAt(`${src}:${refId}`);
  if (!picks?.length) return null;
  const byKey = new Map(lines.flatMap((l) => { const n = runName(l, { src, ref: refId }); return n ? [[runKey(n), { l, n }] as const] : []; }));
  const rows = picks.flatMap((p) => { const hit = byKey.get(p.run_key); return hit ? [{ ...hit, votes: p.votes }] : []; }).slice(0, SHOWN_NEW);
  if (!rows.length) return null;
  return (
    <section aria-labelledby="fav-h" className="grid gap-2">
      <h2 id="fav-h">Run of the show</h2>
      <ol className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="show-favorites">
        {rows.map(({ l, n, votes }) => (
          <li key={runHref(n)} className="flex items-center justify-between gap-3 px-4 py-2">
            <Link href={runHref(n)} className="inline-flex min-h-12 min-w-0 items-center font-semibold underline long-text">{[l.rider, l.horse, placeLabel(l.place), timeOrScore(l.time_sec, l.score)].filter(Boolean).join(" · ")}</Link>
            <span className="shrink-0 text-[15px] num">{votes} {votes === 1 ? "pick" : "picks"}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
