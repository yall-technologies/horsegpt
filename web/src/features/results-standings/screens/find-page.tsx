import type { Metadata } from "next";
import Link from "next/link";
import { findResults, type FindHit } from "../data/published-read";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { ResultsTabs } from "../components/results-tabs";
import { LiveSearch } from "../components/live-search";
import { EntityHits } from "@/components/entities/search";
import { SRC_LABEL, count, historyHref, usd } from "../components/format";
import { FIELD } from "../config/limits";
import { track } from "../data/telemetry";

export const findResultsMetadata: Metadata = { title: "Find results" };

// Find any horse or rider across every published results source we hold.
export async function FindResultsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q: raw = "" } = await searchParams;
  const q = raw.trim().slice(0, FIELD.query);
  const r = q.length >= 2 ? await findResults(q) : null;
  if (r?.ok) {
    track("searches");
    if (!r.data.length) track("search_empty");
  }
  return (
    <div className="mx-auto grid max-w-[1000px] gap-4">
      <PageHeader title="Results" sub="Published results from barrel racing, PRCA rodeo, reining, cow horse, cutting, racing and more. Each with its source." />
      <ResultsTabs current="find" />
      <LiveSearch value={q} label="Horse or rider name" placeholder="For example: Sample Quick Dash" />
      {q.length >= 2 && <EntityHits q={q} heading="Horse and people pages" limit={8} />}
      {!r ? (
        <p className="text-[15.5px] text-muted">Type at least two letters of a horse or rider name. Any word of the name works, like a last name.</p>
      ) : !r.ok ? (
        <ErrorState title={r.offline ? "Published results aren't connected yet" : "Published results can't be searched right now"} body={r.error} />
      ) : !r.data.length ? (
        <EmptyState icon="search" title={`No horse or rider starting with “${q}”`} body="Check the spelling, or try the first word of the registered name." />
      ) : (
        <section aria-labelledby="hits-h" className="grid gap-2">
          <h2 id="hits-h" className="text-[17px]">{r.data.length} {r.data.length === 1 ? "match" : "matches"}</h2>
          <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
            {r.data.map((h) => <HitRow key={`${h.kind}-${h.src}-${h.ref}`} h={h} />)}
          </ul>
        </section>
      )}
    </div>
  );
}

function HitRow({ h }: { h: FindHit }) {
  return (
    <li>
      <Link href={historyHref(h.kind, h.src, h.ref, h.name)} className="flex min-h-16 items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-side md:px-5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] border border-line bg-side text-teal">
          <Icon name={h.kind === "horse" ? "horse" : "user"} size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold underline long-text">{h.name}</span>
          <span className="block text-[14.5px] text-muted">{[h.kind === "horse" ? "Horse" : "Rider", h.detail?.startsWith(h.src === "prca" ? "PRCA" : "Barrel") ? null : SRC_LABEL[h.src] ?? h.src, h.detail].filter(Boolean).join(" · ")}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-bold num">{h.money ? usd(h.money) : <span className="text-[14.5px] font-normal text-muted">No money listed</span>}</span>
          <span className="block text-[14px] text-muted num">{h.results != null ? `${count(h.results)} results` : "See results"}</span>
        </span>
        <Icon name="chevronRight" size={18} className="text-muted" />
      </Link>
    </li>
  );
}
