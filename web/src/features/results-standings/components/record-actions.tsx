import { ButtonLink } from "@core/ui/button";
import { compareHref, type Side } from "../domain/compare-side";
import { SharePage } from "./share-page";

/** Compare, download and share, at the top of a record page. */
export function RecordActions({ side, base, query, name, children }: { side: Side; base: string; query: string; name: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start gap-2">
      <ButtonLink href={compareHref(side)} icon="gauge" size="sm">Compare</ButtonLink>
      <a href={`/results/download/${side.kind}/${side.src}/${encodeURIComponent(side.ref)}${query ? `?${query}` : ""}`} download
        className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line bg-card px-4 text-[15px] font-semibold text-ink no-underline hover:bg-soft">Download a spreadsheet</a>
      {children}
      <SharePage path={base} what={name} />
    </div>
  );
}
