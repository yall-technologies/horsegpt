import Link from "next/link";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { alertsNearMe } from "../data/alerts";
import { moreSwitches } from "../data/more-switches";
import { FeedFrame } from "./feed-frame";
import { LocalDay } from "./local-day";
import { LocalTime } from "./local-time";

const CARD = "grid gap-1 rounded-[16px] border bg-card p-4";
/** Weather warnings and horse disease reports near me, each with where it comes from. */
export async function AlertsPage() {
  const [a, on] = await Promise.all([alertsNearMe(), moreSwitches()]);
  if (!on.alerts) return <FeedFrame title="Alerts near me"><EmptyState icon="alert" title="Alerts are switched off right now" action={{ label: "Back to the feed", href: "/feed" }} /></FeedFrame>;
  if (!a.state) return <FeedFrame title="Alerts near me"><EmptyState icon="pin" title="Which state are you in?" body="Add your state to your account and alerts for it show here." action={{ label: "Open my account", href: "/account" }} /></FeedFrame>;
  return (
    <FeedFrame title="Alerts near me" sub={`For ${a.state} and the states next to it.`}>
      <section aria-labelledby="wx-h" className="grid gap-2"><h2 id="wx-h" className="text-[18px]">Weather in {a.state}</h2>
        {a.weatherDown ? <p className="text-muted">The National Weather Service didn&rsquo;t answer. Try again in a few minutes.</p> : a.weather.length === 0 ? <p className="text-muted">No watches or warnings right now.</p>
          : <ul className="grid gap-2">{a.weather.map((w) => <li key={w.id} className={`${CARD} ${w.severe ? "border-gold-line" : "border-line"}`}><p className="font-semibold">{w.event}{w.severe && " (severe)"}</p><p className="long-text text-[15px] text-muted">{w.area}{w.until && <> · until <LocalTime at={w.until} /></>}</p>{w.advice && <p className="whitespace-pre-line long-text">{w.advice}</p>}</li>)}</ul>}
        <p className="text-[14.5px] text-muted">From the National Weather Service.</p></section>
      <section aria-labelledby="dis-h" className="grid gap-2"><h2 id="dis-h" className="text-[18px]">Horse disease reports</h2>
        {a.disease.length === 0 ? <p className="text-muted">None on file in the last month.</p> : <ul className="grid gap-2">{a.disease.map((d) => <li key={d.id} className={`${CARD} border-line`}><p className="font-semibold">{d.disease}, {[d.county, d.state].filter(Boolean).join(", ")}</p><p className="long-text">{d.title}</p><p className="text-[15px] text-muted"><LocalDay day={d.reportedOn} /> · <a href={d.sourceUrl} target="_blank" rel="noopener noreferrer">{d.sourceName}</a></p></li>)}</ul>}
        <Link href="/health/diseases" className="inline-flex min-h-12 items-center font-semibold">What each disease is and what to do</Link></section>
      <ButtonLink href="/feed/new?text=%23lookout%20" size="sm" icon="pencil" className="justify-self-start">Warn people near me</ButtonLink>
    </FeedFrame>
  );
}
