import { Day } from "@/components/land/day-words";
import { Facts } from "@/components/land/facts";
import { NEED, wordOf } from "../config/limits";
import type { Program } from "../services/rows";

/** Programs that help owners, each with its own page and the day we last looked at it. */
export const ProgramList = ({ list, today }: { list: Program[]; today: string }) => (
  <div className="grid gap-2">
    <p className="text-[15px] text-muted">Call or write first. Programs change, and they decide who they can help.</p>
    <ul className="grid gap-3">{list.map((p) => (
      <li key={p.id} className="grid gap-1 border-b border-line pb-3 last:border-0">
        <p className="font-semibold long-text">{p.name}</p>
        <p className="long-text">{p.what_it_does}</p>
        {p.how_to_ask && <p className="long-text">{p.how_to_ask}</p>}
        <p className="text-[15px] text-muted long-text"><Facts parts={[p.states.length ? p.states.join(", ") : "Every state", ...p.needs.map((n) => wordOf(NEED, n))]} /></p>
        <a href={p.url ?? p.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-self-start font-semibold underline">Open their page</a>
        <p className="text-[15px] text-muted"><span>We last checked this</span> <Day on={p.checked_on} today={today} /></p>
      </li>
    ))}</ul>
  </div>
);
