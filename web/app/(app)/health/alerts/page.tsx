import type { Metadata } from "next";
import Link from "next/link";
import { AlertForm, RemoveAlert } from "@/components/health/alerts-admin";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { isAdminNow } from "@features/admin-support/server";
import { alertsForStates, memberState } from "@/lib/data/health";
import { DISEASES, FEED_DECISION, checkedWords, diseaseForAlert, forDisease, lastChecked, sortAlerts, statesNear } from "@/lib/outbreak";
import { US_STATES, isState } from "@core/config/states";
import { WatchSheet, alertsClose } from "@features/horse-health/server";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "Disease outbreak alerts" };

// Alerts for the member's state (from their profile), or any state with ?state=TX. Admins add and remove alerts.
export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ state?: string; days?: string; near?: string; disease?: string }> }) {
  const sp = await searchParams;
  const mine = await memberState();
  const pick = sp.state?.toUpperCase() ?? "";
  const state = isState(pick) ? pick : mine ?? "TX";
  const days = [30, 60, 90, 180, 365].includes(Number(sp.days)) ? Number(sp.days) : 90;
  const near = sp.near !== "0";
  const diseaseQ = (sp.disease ?? "").slice(0, 40);
  const [res, admin, tz, close] = await Promise.all([alertsForStates(statesNear(state, near), days), isAdminNow(), getTz(), alertsClose()]);
  const howFar = new Map(close.rows.map((a) => [a.id, a.where]));
  const sorted = sortAlerts(res.rows, state);
  const rows = DISEASES.some((d) => d.slug === diseaseQ) ? sorted.filter((a) => diseaseForAlert(a.disease)?.slug === diseaseQ) : forDisease(sorted, diseaseQ);
  const checked = lastChecked(res.rows);
  const today = todayIn(tz);
  const stateName = US_STATES.find(([c]) => c === state)?.[1] ?? state;
  return (
    <>
      <PageHeader title="Disease outbreak alerts" sub={<>Reports from state veterinarians and animal health groups, in the last {days} days. {mine ? `Showing ${stateName}, your state` : `Showing ${stateName}`}{near ? ", and the states next to it." : "."}{!mine && " Add your state to your profile to see yours first."}{!close.knowsPlace && <> <Link href="/settings#barn">Set your barn&apos;s place</Link> to see how far away each one is.</>}</>} />
      <p className="mb-4 rounded-[12px] border border-line bg-card p-3">{checked ? <>Alert list last checked: <span className="num font-semibold">{longDate(checked)}</span>. We only show reports an admin copied from a public source and saved with its link. Nothing is guessed.</> : <>No alerts have been saved for these states yet. We only show reports an admin copied from a public source and saved with its link. Nothing is guessed.</>}</p>
      <form method="get" className="mb-5 flex flex-wrap items-end gap-3" aria-label="Choose a state">
        <div className="field"><label htmlFor="al-state">State</label>
          <select id="al-state" name="state" defaultValue={state} className="input min-h-12 appearance-auto">{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
        <div className="field"><label htmlFor="al-days">How far back</label>
          <select id="al-days" name="days" defaultValue={String(days)} className="input min-h-12 appearance-auto">{[30, 60, 90, 180, 365].map((d) => <option key={d} value={d}>{d} days</option>)}</select></div>
        <div className="field"><label htmlFor="al-near">Nearby states</label>
          <select id="al-near" name="near" defaultValue={near ? "1" : "0"} className="input min-h-12 appearance-auto"><option value="1">Include neighbors</option><option value="0">This state only</option></select></div>
        <div className="field"><label htmlFor="al-dis">Disease</label>
          <select id="al-dis" name="disease" defaultValue={diseaseQ} className="input min-h-12 appearance-auto"><option value="">All</option>{DISEASES.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}</select></div>
        <button type="submit" className="min-h-12 rounded-[12px] border-[1.5px] border-line bg-card px-5 font-semibold hover:bg-soft">Show alerts</button>
      </form>
      {res.state === "missing" ? <NotSwitchedOn what="Outbreak alerts" />
        : res.state === "error" ? <ErrorState title="Alerts didn't load." body="It may be a weak signal. Reload the page to try again." />
        : rows.length === 0 ? (
          <EmptyState icon="shield" title={`No alerts for ${stateName} in the last ${days} days`}
            body={<>That is good news, but it may only mean none were added yet. Check your state veterinarian&apos;s page, and see the <Link href="/health/first-aid">first aid guide</Link> for signs to watch for.</>} />
        ) : (
          <ul className="grid gap-3" aria-label={`Alerts for ${stateName}`}>
            {rows.map((a) => {
              const info = diseaseForAlert(a.disease);
              const sName = US_STATES.find(([c]) => c === a.state)?.[1] ?? a.state;
              return (
              <li key={a.id}>
                <Card className="grid gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {info ? <Link href={`/health/diseases/${info.slug}`} aria-label={`About ${info.name}`}><Badge tone="danger">{a.disease}</Badge></Link> : <Badge tone="danger">{a.disease}</Badge>}
                    <span className="num text-muted">{longDate(a.reportedOn)}</span>
                    <span className="text-muted">{[a.county ? `${a.county} County` : null, sName].filter(Boolean).join(", ")}</span>
                    {howFar.has(a.id) && <Badge tone="warn">{howFar.get(a.id)}</Badge>}
                  </div>
                  <h2 className="long-text text-[18px]">{a.title}</h2>
                  <p>Source: {a.sourceName}. <a href={a.sourceUrl} target="_blank" rel="noopener noreferrer">Read the report</a></p>
                  <p className="text-[14.5px] text-muted">{checkedWords(a)}{info && <> <Link href={`/health/diseases/${info.slug}`}>About {info.name}</Link>.</>}</p>
                  <div><WatchSheet alert={{ id: a.id, title: a.title }} /></div>
                  {admin && <div><RemoveAlert id={a.id} title={a.title} /></div>}
                </Card>
              </li>
              );
            })}
          </ul>
        )}
      <p className="mt-4 text-[14.5px] text-muted">Alerts are added by HorseGPT admins from public reports such as the <a href="https://equinediseasecc.org/" target="_blank" rel="noopener noreferrer">Equine Disease Communication Center</a> and your state veterinarian. They may be late. If a horse near you is sick, call your vet. <Link href="/health/diseases">Read about each disease</Link>.</p>
      {admin && (
        <section className="mt-8 max-w-3xl" aria-labelledby="al-add">
          <h2 id="al-add" className="mb-2 text-[19px]">Add an alert (admins)</h2>
          <Card><AlertForm today={today} state={state} /></Card>
          <p className="mt-3 text-[14.5px] text-muted">{FEED_DECISION.words}</p>
        </section>
      )}
    </>
  );
}
