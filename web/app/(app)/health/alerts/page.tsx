import type { Metadata } from "next";
import Link from "next/link";
import { AlertForm, RemoveAlert } from "@/components/health/alerts-admin";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { isAdminNow } from "@/lib/data/admin";
import { alertsNear, memberState } from "@/lib/data/health";
import { US_STATES, isState } from "@/lib/states";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Disease outbreak alerts" };

// Alerts for the member's state (from their profile), or any state with ?state=TX. Admins add and remove alerts.
export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ state?: string; days?: string }> }) {
  const sp = await searchParams;
  const mine = await memberState();
  const pick = sp.state?.toUpperCase() ?? "";
  const state = isState(pick) ? pick : mine ?? "TX";
  const days = [30, 60, 90, 180, 365].includes(Number(sp.days)) ? Number(sp.days) : 90;
  const [res, admin, tz] = await Promise.all([alertsNear(state, days), isAdminNow(), getTz()]);
  const today = todayIn(tz);
  const stateName = US_STATES.find(([c]) => c === state)?.[1] ?? state;
  return (
    <>
      <PageHeader title="Disease outbreak alerts" sub={<>Reports from state veterinarians and animal health groups, in the last {days} days. {mine ? `Showing ${stateName}, your state.` : `Showing ${stateName}. Add your state to your profile to see yours first.`}</>} />
      <form method="get" className="mb-5 flex flex-wrap items-end gap-3" aria-label="Choose a state">
        <div className="field"><label htmlFor="al-state">State</label>
          <select id="al-state" name="state" defaultValue={state} className="input min-h-12 appearance-auto">{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
        <div className="field"><label htmlFor="al-days">How far back</label>
          <select id="al-days" name="days" defaultValue={String(days)} className="input min-h-12 appearance-auto">{[30, 60, 90, 180, 365].map((d) => <option key={d} value={d}>{d} days</option>)}</select></div>
        <button type="submit" className="min-h-12 rounded-[12px] border-[1.5px] border-line bg-card px-5 font-semibold hover:bg-soft">Show alerts</button>
      </form>
      {res.state === "missing" ? <NotSwitchedOn what="Outbreak alerts" />
        : res.state === "error" ? <ErrorState title="Alerts didn't load." body="It may be a weak signal. Reload the page to try again." />
        : res.rows.length === 0 ? (
          <EmptyState icon="shield" title={`No alerts for ${stateName} in the last ${days} days`}
            body={<>That is good news, but it may only mean none were added yet. Check your state veterinarian&apos;s page, and see the <Link href="/health/first-aid">first aid guide</Link> for signs to watch for.</>} />
        ) : (
          <ul className="grid gap-3" aria-label={`Alerts for ${stateName}`}>
            {res.rows.map((a) => (
              <li key={a.id}>
                <Card className="grid gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="danger">{a.disease}</Badge>
                    <span className="num text-muted">{longDate(a.reportedOn)}</span>
                    <span className="text-muted">{[a.county ? `${a.county} County` : null, stateName].filter(Boolean).join(", ")}</span>
                  </div>
                  <h2 className="long-text text-[18px]">{a.title}</h2>
                  <p>Reported by {a.sourceName}. <a href={a.sourceUrl} target="_blank" rel="noopener noreferrer">Read the report</a></p>
                  {admin && <div><RemoveAlert id={a.id} title={a.title} /></div>}
                </Card>
              </li>
            ))}
          </ul>
        )}
      <p className="mt-4 text-[14.5px] text-muted">Alerts are added by HorseGPT admins from public reports. They may be late. If a horse near you is sick, call your vet.</p>
      {admin && (
        <section className="mt-8 max-w-3xl" aria-labelledby="al-add">
          <h2 id="al-add" className="mb-2 text-[19px]">Add an alert (admins)</h2>
          <Card><AlertForm today={today} state={state} /></Card>
        </section>
      )}
    </>
  );
}
