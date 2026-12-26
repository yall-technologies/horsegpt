import { ShareOut } from "@/components/social/share-out";
import { ButtonLink } from "@core/ui/button";
import { compareHref, type Side } from "../domain/compare-side";

/** Compare, download and share, at the top of a record page. */
export function RecordActions({ side, base, query, name }: { side: Side; base: string; query: string; name: string }) {
  return (
    <div className="flex flex-wrap items-start gap-2">
      <ButtonLink href={compareHref(side)} icon="gauge" size="sm">Compare</ButtonLink>
      <a href={`/results/download${base.slice("/results".length)}${query ? `?${query}` : ""}`} download
        className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line bg-card px-4 text-[15px] font-semibold text-ink no-underline hover:bg-soft">Download a spreadsheet</a>
      <ShareOut path={base} what={name} />
    </div>
  );
}
