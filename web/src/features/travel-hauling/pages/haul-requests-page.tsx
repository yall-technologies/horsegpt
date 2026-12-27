import { ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { longDate, todayIn } from "@/lib/care-dates";
import { listTrips } from "@/lib/data/travel";
import { HaulRequestCard } from "../components/haul-request-card";
import { PlanBackLink } from "../components/plan-back-link";
import { myHaulRequests } from "../data/haul-requests";

const OPEN = ["asked", "quoted", "accepted"];

export async function HaulRequestsPage() {
  const today = todayIn(await getTz());
  const [requests, trips, canReview] = await Promise.all([myHaulRequests(), listTrips(), readLiveFlag("haul_reviews")]);
  const choices = trips.rows.filter((t) => (t.returnOn ?? t.leaveOn) >= today).map((t) => ({ id: t.id, label: `${t.title}, ${longDate(t.leaveOn)}` }));
  const groups = [
    { id: "now", title: "Going on now", rows: requests.rows.filter((r) => OPEN.includes(r.status)) },
    { id: "past", title: "Finished", rows: requests.rows.filter((r) => !OPEN.includes(r.status)) },
  ].filter((g) => g.rows.length);
  return (
    <div className="mx-auto grid max-w-[760px] gap-6">
      <PlanBackLink href="/travel/haul" label="Hauling board" />
      <PageHeader title="Your haul requests" sub="Hauls you asked for, and hauls people asked you for." action={<ButtonLink href="/travel/haul" icon="search">Find a haul</ButtonLink>} />
      {requests.failed ? <p role="alert" className="error-box">Your requests didn&rsquo;t load. Reload the page.</p>
        : groups.length === 0 ? <EmptyState icon="share" title="No requests yet" body="Ask for a space on the hauling board, or offer to haul for somebody." action={{ label: "Open the hauling board", href: "/travel/haul" }} /> : null}
      {groups.map((g) => (
        <section key={g.id} aria-labelledby={`${g.id}-h`} className="grid gap-3">
          <h2 id={`${g.id}-h`} className="text-[20px]">{g.title}</h2>
          <ul className="grid gap-3">{g.rows.map((r) => <li key={r.id}><HaulRequestCard r={r} trips={choices} today={today} canReview={canReview} /></li>)}</ul>
        </section>
      ))}
    </div>
  );
}
