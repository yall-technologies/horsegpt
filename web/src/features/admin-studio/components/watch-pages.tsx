import { whenText } from "@/lib/booking-core";
import { lookWords, type WatchPageRow } from "../domain/watch-words";

/** The rule pages the feed is fed from, and when each was last looked at. */
export function WatchPages({ rows, failed, tz }: { rows: WatchPageRow[]; failed: boolean; tz: string }) {
  if (failed) return <p role="alert" className="error-box mt-2">The watched pages didn&rsquo;t load. Try again.</p>;
  const looked = rows.filter((r) => r.last_checked).length;
  return (
    <>
      <p className="mt-2 text-[15px] text-muted">
        {looked === 0 ? "No rule page has been looked at yet, so this feed can't find a change." : `${looked} of ${rows.length} rule pages have been looked at.`}
      </p>
      <ul className="mt-3 grid gap-2" data-testid="rulebook-watch">
        {rows.map((r) => (
          <li key={r.id} className="rounded-[12px] border border-line p-3">
            <a href={r.url} target="_blank" rel="noreferrer noopener" className="break-all">{r.url}</a>
            <p className="mt-1 text-[14px] text-muted">{lookWords(r)}{r.last_checked ? `, ${whenText(r.last_checked, tz)}` : ""}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
