import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@core/ui";
import { socialLimits } from "../../config/limits";
import { socialSwitch } from "../../config/switches";
import { LoadFailed } from "../../posts/states";
import { myPostInsights } from "../insight-data";
import { InsightTable } from "../insight-table";

export const insightsMetadata: Metadata = { title: "Insights" };

// W39: how my posts did over the Admin's window. Numbers come from the nightly roll-up of real rows.
export async function InsightsScreen() {
  if (!(await socialSwitch("social_insights"))) return <EmptyState icon="newsfeed" title="Insights are switched off" body="Counting goes on, so nothing is lost." action={{ label: "Back to the feed", href: "/feed" }} />;
  const L = await socialLimits();
  const r = await myPostInsights(L.social_insights_days);
  if (r.state === "error") return <LoadFailed what="your insights" href="/insights" />;
  const sum = (k: "views" | "reactions" | "comments" | "reposts") => r.rows.reduce((n, x) => n + x[k], 0);
  return (
    <div className="mx-auto grid max-w-[880px] gap-4">
      <PageHeader title="Insights" sub={`Your posts, the last ${L.social_insights_days} days. Updated each night.`} />
      {r.rows.length === 0 ? <p className="text-muted">No posts yet.</p> : (
        <InsightTable caption="Your posts" heads={["Post", "Views", "Reactions", "Comments", "Reposts"]}
          rows={r.rows.map((x) => [x.body || "(photo or video)", x.views, x.reactions, x.comments, x.reposts])}
          totals={["All posts", sum("views"), sum("reactions"), sum("comments"), sum("reposts")]} />
      )}
    </div>
  );
}
