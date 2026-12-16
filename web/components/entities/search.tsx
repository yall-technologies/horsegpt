import { ENTITY_TABS, type EntityTab } from "@/lib/entity-core";
import { searchEntities } from "@/lib/data/entities";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { EntityRow } from "./bits";

/** Entity hits for a typed name: used on /horse and on the results finder. */
export async function EntityHits({ q, tab = "all", heading, limit = 40 }: { q: string; tab?: EntityTab; heading?: string; limit?: number }) {
  const r = await searchEntities(q, tab, limit);
  if (r.state === "missing") return <EmptyState icon="horse" title="Horse and people pages aren't switched on yet" body="They fill in once the horse and people records are connected. Published results still work in Find results." action={{ label: "Find results", href: "/results/find" }} />;
  if (r.state === "error") return <ErrorState title="Horses and people can't be searched right now" body="Nothing is lost. Try again in a minute." />;
  if (!r.rows.length) {
    return <EmptyState icon="search" title={`No ${tab === "all" ? "horse or person" : ENTITY_TABS.find((t) => t.key === tab)!.label.toLowerCase().replace(/s$/, "")} starting with “${q}”`} body="Check the spelling, or try the first word of the registered name." />;
  }
  return (
    <section aria-labelledby="ent-h" className="grid gap-2">
      <h2 id="ent-h" className="text-[17px]">{heading ?? `${r.rows.length} ${r.rows.length === 1 ? "match" : "matches"}`}</h2>
      <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">{r.rows.map((h) => <EntityRow key={`${h.kind}-${h.slug}`} hit={h} />)}</ul>
    </section>
  );
}
