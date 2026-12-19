import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon, PageHeader } from "@core/ui";
import { supabaseServer } from "@core/supabase/server";
import { socialLimits } from "../../config/limits";
import { socialSwitch } from "../../config/switches";
import { LoadFailed } from "../../posts/states";
import { managedPages } from "../../pageplus/page-plus-data";
import { pageInsights } from "../insight-data";
import { InsightTable } from "../insight-table";

export const pageInsightsMetadata: Metadata = { title: "Page insights" };

// W39: a page's daily numbers for its owner and page admins.
export async function PageInsightsScreen({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const back = <Link href={`/profiles/${slug}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Page</Link>;
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("id, name").eq("slug", slug).maybeSingle();
  const page = data as { id: string; name: string } | null;
  const [on, mine, L] = await Promise.all([socialSwitch("social_insights"), managedPages(), socialLimits()]);
  if (!page || !mine.some((m) => m.id === page.id)) return <div className="mx-auto grid max-w-[880px] gap-3">{back}<EmptyState icon="lock" title="Page managers only" body="Ask the page's owner to make you a page admin." /></div>;
  if (!on) return <div className="mx-auto grid max-w-[880px] gap-3">{back}<EmptyState icon="newsfeed" title="Insights are switched off" body="Counting goes on." /></div>;
  const r = await pageInsights(page.id, L.social_insights_days);
  const sum = (k: "views" | "new_followers" | "posts") => r.rows.reduce((n, x) => n + x[k], 0);
  return (
    <div className="mx-auto grid max-w-[880px] gap-4">
      {back}<PageHeader title={`${page.name}: insights`} sub={`The last ${L.social_insights_days} days. Updated each night.`} />
      {r.state === "error" ? <LoadFailed what="page insights" href={`/profiles/${slug}/insights`} /> : r.rows.length === 0 ? <p className="text-muted">No numbers yet. They start the night after people visit.</p> : (
        <InsightTable caption="Page numbers by day" heads={["Day", "Views", "New followers", "Followers", "Posts as the page"]}
          rows={r.rows.map((x) => [new Date(x.day).toLocaleDateString(), x.views, x.new_followers, x.followers, x.posts])}
          totals={["Total", sum("views"), sum("new_followers"), r.rows[0]?.followers ?? 0, sum("posts")]} />
      )}
    </div>
  );
}
