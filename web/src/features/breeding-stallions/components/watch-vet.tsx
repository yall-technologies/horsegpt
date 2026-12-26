import { SourceChip } from "@core/ui/source";
import { FOAL_WATCH_SOURCES, VET_LINE } from "@/lib/breeding/foal-watch";

const VET_SOURCES = 2;

/** When to call the vet, with where it comes from. */
export function WatchVet() {
  return (
    <aside aria-labelledby="vet-h" className="rounded-[16px] border border-error-line bg-error-soft px-4 py-3 md:px-5">
      <h2 id="vet-h" className="sr-only">When to call your vet</h2>
      <p className="long-text">{VET_LINE}
        {FOAL_WATCH_SOURCES.slice(0, VET_SOURCES).map((s, i) => <SourceChip key={s.id} source={{ id: i + 1, label: s.label, href: s.href }} />)}</p>
    </aside>
  );
}
