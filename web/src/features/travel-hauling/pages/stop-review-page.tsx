import Link from "next/link";
import { ActionButton } from "@/components/travel/action-button";
import { StopList } from "@/components/travel/stops";
import { Card, EmptyState, PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { listStops } from "@/lib/data/travel";
import { stateName } from "@/lib/travel/states";
import { decideStopFixAction } from "../actions/decide-stop-fix";
import { PlanBackLink } from "../components/plan-back-link";
import { ReportedReviewCard } from "../components/reported-review";
import { StopReviewButtons } from "../components/stop-line";
import { openStopFixes, type StopFix } from "../data/stop-extras";
import { reportedReviews } from "../data/reviews";
import { FIX_FIELDS, wordFor } from "../domain/words";

function FixCard({ fix: f }: { fix: StopFix }) {
  return (
    <Card className="grid gap-2">
      <h3 className="long-text text-[17px]"><Link href={`/travel/stops/${f.stop_id}`}>{f.stop ? `${f.stop.name}, ${stateName(f.stop.state)}` : "A stop"}</Link></h3>
      <p className="long-text"><span className="font-semibold">{wordFor(FIX_FIELDS, f.field)}{f.field === "closed" ? "" : ":"}</span> {f.field === "closed" ? "" : f.value}</p>
      <div className="flex flex-wrap gap-2">
        <ActionButton action={decideStopFixAction} hidden={{ fix: f.id, stop: f.stop_id, take: "1" }} label={f.field === "closed" ? "Hide the stop" : "Make the change"} busy="Saving…" variant="primary" />
        <ActionButton action={decideStopFixAction} hidden={{ fix: f.id, stop: f.stop_id, take: "0" }} label="Leave it" busy="Saving…" />
      </div>
    </Card>
  );
}

/** Staff only: stops waiting to be listed, and corrections members sent. */
export async function StopReviewPage() {
  if (!(await getMe())?.isAdmin) return (
    <div className="mx-auto grid max-w-[720px] gap-5">
      <PlanBackLink href="/travel/stops" label="Places to stop" />
      <PageHeader title="Review stops" sub="Only HorseGPT reviewers can list or hide stops members add." />
      <EmptyState icon="lock" title="Only reviewers can see this page" body="Stops you add show here for a reviewer to check. You can still browse every listed stop." action={{ label: "See overnight stops", href: "/travel/stops" }} />
    </div>
  );
  const [stops, fixes, reported] = await Promise.all([listStops({ status: ["pending", "hidden"] }), openStopFixes(), reportedReviews()]);
  return (
    <div className="mx-auto grid max-w-[1040px] gap-5">
      <PlanBackLink href="/travel/stops" label="Places to stop" />
      <PageHeader title="Review stops" sub="Check the place takes horses and the website is real before listing it." />
      {(stops.failed || fixes.failed || reported.failed) && <p role="alert" className="error-box">Part of this page didn&rsquo;t load. Reload it.</p>}
      {!stops.failed && (stops.rows.length === 0 ? <EmptyState icon="check" title="Nothing waiting" body="Every stop members added has been reviewed." />
        : <StopList stops={stops.rows} renderActions={Object.fromEntries(stops.rows.map((s) => [s.id, <StopReviewButtons key={s.id} stop={s} />]))} />)}
      <section aria-labelledby="rep-h" className="grid gap-3">
        <h2 id="rep-h" className="text-[20px]">Reported reviews</h2>
        {reported.rows.length === 0 ? <p className="text-muted">No reviews reported.</p> : <ul className="grid gap-3 md:grid-cols-2">{reported.rows.map((r) => <li key={r.review_id}><ReportedReviewCard r={r} /></li>)}</ul>}
      </section>
      <section aria-labelledby="fix-h" className="grid gap-3">
        <h2 id="fix-h" className="text-[20px]">Corrections from members</h2>
        {fixes.rows.length === 0 ? <p className="text-muted">None waiting.</p> : <ul className="grid gap-3 md:grid-cols-2">{fixes.rows.map((f) => <li key={f.id}><FixCard fix={f} /></li>)}</ul>}
      </section>
    </div>
  );
}
