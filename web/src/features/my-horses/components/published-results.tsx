import Link from "next/link";
import { ResultsBlock } from "@/components/entities/results-block";
import type { Published } from "../services/load-published";
import { prizeYears } from "../domain/prize-years";
import { PrizeYears } from "./prize-years";

export function PublishedResults({ found, mine }: { found: Published; mine: boolean }) {
  if (found.state === "none") return null;
  if (found.state === "claimed") {
    return (
      <section aria-labelledby="published" className="grid gap-3">
        <h2 id="published">Published results</h2>
        <ResultsBlock kind="horse" lists={found.lists} />
        <PrizeYears rows={prizeYears(found.lists.flatMap((l) => (l.res.ok ? l.res.data : [])))} />
        <p><Link href={`/horse/${found.slug}`} className="inline-flex min-h-12 items-center font-semibold underline">Open the public page</Link></p>
      </section>
    );
  }
  return (
    <section aria-labelledby="published" className="grid gap-2 rounded-[16px] border border-line bg-side p-4" data-testid="published-maybe">
      <h2 id="published">Published results may exist</h2>
      <p className="long-text">Results we hold list a horse with this name, {found.hit.name}. {mine ? "If it's yours, claim that page and its results show here." : "It may or may not be this horse."}</p>
      <p><Link href={`/horse/${found.hit.slug}`} className="inline-flex min-h-12 items-center font-semibold underline">{mine ? "See the page and claim it" : "See that page"}</Link></p>
    </section>
  );
}
