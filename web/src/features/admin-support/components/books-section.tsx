import { Section } from "./bits";
import { offBy, problemWords, shortRef, type BooksCheck } from "../domain/books";

/** What last night's money check found, on Admin home. Shown only when something doesn't add up. */
export function BooksSection({ last }: { last: BooksCheck | null }) {
  if (!last || last.problems === 0) return null;
  const more = last.problems - last.detail.length;
  return (
    <Section id="books" title="Money that doesn't add up" sub="Found by the nightly check. Nothing was changed.">
      <ul className="divide-y divide-line rounded-[16px] border border-line bg-card px-4">
        {last.detail.map((d) => (
          <li key={`${d.problem}-${d.ref}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 text-[16px]">
            <span>{problemWords(d.problem)}</span>
            <span className="tabular-nums">{offBy(d.off_by)} <span className="text-[14px] text-muted">record {shortRef(d.ref)}</span></span>
          </li>
        ))}
      </ul>
      {more > 0 && <p className="text-[15px] text-muted">And {more} more. The biggest are shown.</p>}
    </Section>
  );
}
