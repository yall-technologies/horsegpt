import Link from "next/link";
import { marketHref, type Filters } from "@/lib/market/core";
import type { Place } from "../data/browse-options";
import { linkClass } from "./section";

// Lines above the results that say what is being left out or limited, each with a way out.
export function BrowseNotes({ f, asked, soldOn, boardsOn, problem }: {
  f: Filters; asked: { sold: boolean; group: boolean }; soldOn: boolean; boardsOn: boolean; problem: Place["problem"];
}) {
  const line = "flex flex-wrap items-center gap-x-3 rounded-[12px] border border-line bg-card px-3.5 py-2";
  const out = `${linkClass} inline-flex min-h-11 items-center`;
  return (
    <div aria-live="polite" className="grid gap-2 empty:hidden">
      {problem === "unknown" && <p className={line}>We couldn&rsquo;t find that place. These results are shown without distance.</p>}
      {problem === "down" && <p className={line}>Place search isn&rsquo;t answering right now. These results are shown without distance.</p>}
      {f.group && <p className={line}><span>Showing one group&rsquo;s sale board.</span><Link href={marketHref(f, { group: "" })} className={out}>Show all ads</Link></p>}
      {asked.group && !boardsOn && <p className={line}>Group sale boards are switched off right now, so all ads are shown.</p>}
      {f.sold && <p className={line}><span>Showing ads that have sold.</span><Link href={marketHref(f, { sold: false })} className={out}>Show ads for sale</Link></p>}
      {asked.sold && !soldOn && <p className={line}>Sold prices are switched off right now, so ads for sale are shown.</p>}
    </div>
  );
}
