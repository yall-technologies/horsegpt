import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate } from "@/lib/care-dates";
import { KudosButton } from "../components/ride-page/kudos-button";
import { rideList } from "../data/lists";
import { loadRideRules } from "../data/load-rules";
import { rideFeed } from "../data/open-ride";
import { getUnits } from "../data/units";
import { distWords, KIND_LABEL, minutesWords } from "../domain/ride-core";
import { entryLabel } from "../domain/ride-lists";

export const feedMetadata: Metadata = { title: "Others' rides" };

const TABS = [["all", "Everyone", "/ride/feed"], ["following", "People I follow", "/ride/feed?tab=following"]] as const;

export async function FeedPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const tab = (await searchParams).tab === "following" ? "following" : "all";
  const header = <PageHeader title="Others' rides" sub="Rides members shared. Say well done." />;
  if (!(await loadRideRules()).on.social) return <>{header}<EmptyState title="This is switched off right now" body="Your own rides are still in your log." action={{ label: "Back to Riding", href: "/ride" }} /></>;
  const [rides, units, dayTypes] = await Promise.all([rideFeed(tab === "following"), getUnits(), rideList("day_type", true)]);
  return (
    <>
      {header}
      <nav aria-label="Which rides" className="mb-4 flex flex-wrap gap-2">
        {TABS.map(([key, label, href]) => (
          <Link key={key} href={href} aria-current={tab === key ? "page" : undefined}
            className={`inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] px-4 font-semibold no-underline ${tab === key ? "border-teal bg-teal text-white hover:text-white" : "border-line bg-card text-ink"}`}>{label}</Link>
        ))}
      </nav>
      {rides.failed ? <ErrorState title="Rides didn't load." body="Reload the page to try again." />
        : rides.rows.length === 0 ? (
          <EmptyState title="No shared rides yet" body={tab === "following" ? "Follow riders, and the rides they share show up here." : "When members share a ride, it shows up here."}
            action={{ label: "Log a ride", href: "/ride/log" }} />
        ) : (
          <ul className="grid max-w-3xl gap-3" aria-label="Shared rides">
            {rides.rows.map((r) => {
              const title = `${entryLabel(dayTypes.rows, r.day_type) ?? KIND_LABEL[r.kind] ?? "Session"}${r.horse_name ? ` on ${r.horse_name}` : ""}`;
              const who = r.mine ? "You" : r.rider_name;
              return (
                <li key={r.id}>
                  <Card className="grid gap-2">
                    <p><Link href={`/ride/${r.id}`} className="inline-flex min-h-12 items-center font-semibold long-text">{title}, {who}</Link></p>
                    <p className="text-[15px] text-muted long-text">{[longDate(r.on_date), r.minutes ? minutesWords(r.minutes) : null, r.distance_m ? distWords(r.distance_m, units) : null,
                      `${r.comments} ${r.comments === 1 ? "comment" : "comments"}`].filter(Boolean).join(" · ")}</p>
                    {r.mine ? <p className="text-[15px] text-muted">{r.kudos} said well done</p> : <KudosButton logId={r.id} given={r.i_gave} count={r.kudos} about={`${title}, ${who}`} />}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
    </>
  );
}
