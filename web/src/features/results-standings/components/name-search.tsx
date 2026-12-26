import Link from "next/link";
import { LiveSearch } from "@/components/results/live-search";
import { SRC_LABEL } from "@/components/results/format";
import { findResults } from "@/lib/data/results-read";
import { ErrorState } from "@core/ui/error-state";
import { sideText, type Side } from "../domain/compare-side";

const MIN_SEARCH = 2;

/** Find a horse or rider in the published results and go on with them. */
export async function NameSearch({ q, label, extra, fits = () => true, href }: { q: string; label: string; extra?: Record<string, string>; fits?: (s: Side) => boolean; href: (s: Side, name: string) => string }) {
  const found = q.length >= MIN_SEARCH ? await findResults(q) : null;
  const hits = found?.ok ? found.data.map((h) => ({ h, side: { kind: h.kind, src: h.src, ref: h.ref } satisfies Side })).filter((x) => fits(x.side)) : [];
  return (
    <section className="grid gap-3">
      <LiveSearch value={q} label={label} placeholder="Type a name" extra={extra} />
      {found && !found.ok && <ErrorState title="The search didn't work" body={found.error} />}
      {found?.ok && !hits.length && <p role="status" className="rounded-[16px] border border-line bg-card p-4">Nobody by that name has results here. Try another spelling.</p>}
      {hits.length > 0 && (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="name-hits">
          {hits.map(({ h, side }) => (
            <li key={sideText(side)}><Link href={href(side, h.name)} className="grid min-h-14 content-center px-4 py-2 text-ink no-underline hover:bg-side">
              <span className="font-semibold underline long-text">{h.name}</span>
              <span className="text-[14.5px] text-muted">{[h.kind === "horse" ? "Horse" : "Rider", SRC_LABEL[h.src]].join(" · ")}</span>
            </Link></li>
          ))}
        </ul>
      )}
    </section>
  );
}
