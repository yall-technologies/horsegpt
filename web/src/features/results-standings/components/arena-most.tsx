import Link from "next/link";
import { count, historyHref } from "@/components/results/format";
import { readLiveFlag } from "@core/policy/live-flag";
import { MOST_AT_ARENA } from "../config/limits";
import { arenaLeaders, type ArenaLeader } from "../data/leaders";

function Most({ title, kind, rows }: { title: string; kind: "rider" | "horse"; rows: ArenaLeader[] }) {
  return (
    <section aria-labelledby={`most-${kind}`} className="grid content-start gap-2">
      <h2 id={`most-${kind}`}>{title}</h2>
      <ol className="divide-y divide-line rounded-[16px] border border-line bg-card">
        {rows.map((r) => (
          <li key={r.ref} className="flex items-center gap-3 px-4 py-1 md:px-5">
            <Link href={historyHref(kind, "barrel", r.ref, r.name)} className="inline-flex min-h-12 min-w-0 flex-1 items-center font-semibold underline long-text">{r.name}</Link>
            <span><strong className="num">{count(r.runs)}</strong> <span className="text-muted">{r.runs === 1 ? "run" : "runs"}</span></span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The riders and horses with the most runs at an arena. Goes with the leaders switch, because both read the same nightly totals. */
export async function ArenaMost({ venue }: { venue: string }) {
  if (!(await readLiveFlag("results_leaders"))) return null;
  const [riders, horses] = await Promise.all([arenaLeaders(venue, "rider", MOST_AT_ARENA), arenaLeaders(venue, "horse", MOST_AT_ARENA)]);
  if (!riders?.length && !horses?.length) return null;
  return (
    <div className="grid gap-5 md:grid-cols-2" data-testid="arena-most">
      {riders?.length ? <Most title="Riders who run here most" kind="rider" rows={riders} /> : null}
      {horses?.length ? <Most title="Horses that run here most" kind="horse" rows={horses} /> : null}
    </div>
  );
}
