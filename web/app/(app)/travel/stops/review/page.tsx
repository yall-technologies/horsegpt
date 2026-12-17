import type { Metadata } from "next";
import Link from "next/link";
import { StopList } from "@/components/travel/stops";
import { Button, EmptyState, Icon, PageHeader } from "@/components/ui";
import { listStops } from "@/lib/data/travel";
import { getMe } from "@/lib/supabase/server";
import { reviewStopAction } from "../../actions";

export const metadata: Metadata = { title: "Review stops" };

// Admins only: stops waiting for review. List them for everyone, or hide them.
export default async function ReviewStopsPage() {
  const me = await getMe();
  if (!me?.isAdmin) return (
    <div className="mx-auto grid max-w-[720px] gap-5">
      <div><Link href="/travel/stops" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Overnight stops</Link></div>
      <PageHeader title="Review stops" sub="Only HorseGPT reviewers can list or hide stops members add." />
      <EmptyState icon="lock" title="Only reviewers can see this page" body="Stops you add show here for a reviewer to check. You can still browse every listed stop." action={{ label: "See overnight stops", href: "/travel/stops" }} />
    </div>
  );
  const stops = await listStops({ status: ["pending", "hidden"] });
  const actions = Object.fromEntries(stops.rows.map((s) => [s.id, (
    <form key={s.id} action={reviewStopAction} className="flex flex-wrap gap-2">
      <input type="hidden" name="stop" value={s.id} />
      {s.status !== "listed" && <Button type="submit" name="to" value="listed" size="sm" variant="primary" icon="check">List it</Button>}
      {s.status !== "hidden" && <Button type="submit" name="to" value="hidden" size="sm" variant="danger" icon="eyeOff">Hide it</Button>}
    </form>
  )]));
  return (
    <div className="mx-auto grid max-w-[1040px] gap-5">
      <div><Link href="/travel/stops" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Overnight stops</Link></div>
      <PageHeader title="Review stops" sub="Check the place takes horses and the website is real before listing it." />
      {stops.failed ? <p role="alert" className="error-box">The stops didn&rsquo;t load. Reload the page.</p>
        : stops.rows.length === 0 ? <EmptyState icon="check" title="Nothing waiting" body="Every stop members added has been reviewed." />
        : <StopList stops={stops.rows} renderActions={actions} />}
    </div>
  );
}
