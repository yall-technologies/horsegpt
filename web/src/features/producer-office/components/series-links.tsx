import Link from "next/link";
import { publicSeriesFor } from "../data/series-read";
import { linkClass } from "./section";

/** On the public event page: the series this show counts in. */
export async function SeriesLinks({ eventId }: { eventId: string }) {
  const rows = await publicSeriesFor(eventId);
  if (!rows.length) return null;
  return (
    <div className="rounded-[12px] border border-line bg-card px-4 py-2">
      <p className="font-semibold">This show counts in</p>
      <ul>{rows.map((s) => <li key={s.id}><Link href={`/series/${s.id}`} className={`${linkClass} inline-flex min-h-11 items-center long-text`}>{s.name}</Link></li>)}</ul>
    </div>
  );
}
