import Link from "next/link";
import { EmptyState, ErrorState } from "@core/ui";
import { emptySearches } from "../server/admin-empty-searches";
import { closeEmptySearchAction } from "../services/close-empty-search-action";
import { NotOnYet, Section, when } from "./bits";
import { ReasonForm } from "./reason-form";

const WEEKS = 4;
const SHOWN = 50;
const PLACE: Record<string, { name: string; path: string }> = {
  search: { name: "Main search", path: "/search" }, people: { name: "Find people", path: "/people" }, events: { name: "Events", path: "/events" },
  directory: { name: "Find a pro", path: "/directory" }, market: { name: "Market", path: "/market" },
};
const people = (n: number) => `${n} ${Number(n) === 1 ? "member" : "members"}`;

// What members looked for and nobody found: the gaps in our horse data, most asked first. Never shows who searched.
export async function EmptySearches() {
  const res = await emptySearches(WEEKS, SHOWN);
  return (
    <Section id="empty-searches" title="Searches that found nothing" sub={`The last ${WEEKS} weeks, most asked first. Fill these gaps next. It never shows who searched.`}>
      {res.state === "missing" ? <NotOnYet what="The list of empty searches" />
        : res.state !== "ok" ? <ErrorState title="Empty searches didn't load" body="Reload the page to try again." />
        : res.rows.length === 0 ? <EmptyState icon="search" title="Every search found something" body="When a member searches and nothing comes up, the words show here." />
        : (
          <ul className="grid gap-3">
            {res.rows.map((r) => {
              const at = PLACE[r.place];
              return (
                <li key={`${r.place}|${r.words}`} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
                  <h3 className="text-[17px] long-text">{r.words}</h3>
                  <p className="text-[15px] text-muted tabular-nums">
                    {people(r.members)}, {r.this_week} this week · {at?.name ?? r.place} · last {when(r.last_at)}{Number(r.weeks) > 1 ? ` · came back in ${r.weeks} weeks` : ""}
                  </p>
                  {at && <Link href={`${at.path}?q=${encodeURIComponent(r.words)}`} className="inline-flex min-h-11 items-center font-semibold text-teal-dark underline underline-offset-4">Try this search</Link>}
                  <details>
                    <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">Close it</summary>
                    <ReasonForm action={closeEmptySearchAction} hidden={{ place: r.place, words: r.words }} reasonLabel="What you did about it" buttons={[
                      { value: "added", label: "We added it", variant: "primary" }, { value: "not_needed", label: "Not needed" }]} />
                  </details>
                </li>
              );
            })}
          </ul>
        )}
    </Section>
  );
}
