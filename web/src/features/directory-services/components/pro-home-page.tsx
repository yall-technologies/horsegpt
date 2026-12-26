import Link from "next/link";
import { getTz } from "@core/config/tz";
import { priceText, whenText } from "@/lib/booking-core";
import { bizPage } from "../data/pages";
import { numbersOf } from "../data/work";
import { change } from "../domain/numbers";
import { dayText, REPLY, starsText } from "../domain/words";
import { Part, Quiet, Row } from "./frame";
import { needBusiness, ProFrame } from "./pro-frame";

const DAYS = 30;
const SEEN: readonly (readonly [string, string])[] = [["view", "Opened your page"], ["call", "Tapped call"], ["text", "Tapped text"], ["email", "Tapped email"], ["directions", "Tapped directions"], ["website", "Opened the website"]];

function Now({ href, n, label }: { href: string; n: string | number; label: string }) {
  return <li><Link href={href} className="grid h-full gap-0.5 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink"><span className="num text-[26px] font-bold">{n}</span><span className="text-[15px]">{label}</span></Link></li>;
}
/** The business at a glance: what waits for an answer, what's next, who's due, and how the page did. */
export async function ProHomePage({ params }: { params: Promise<{ id: string }> }) {
  const b = await needBusiness((await params).id), at = `/directory/pro/${b.id}`;
  const [n, page, tz] = await Promise.all([numbersOf(b.id, DAYS), bizPage(b.id), getTz()]);
  if (!n) return <ProFrame b={b} tab=""><Quiet>The numbers didn&rsquo;t load. Reload the page to try again.</Quiet></ProFrame>;
  const fixes = page?.edits?.length ?? 0, seen = SEEN.filter(([k]) => n.now[k] || n.before[k]);
  return (
    <ProFrame b={b} tab="">
      <ul className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-label="Right now">
        <Now href={`${at}/asks`} n={n.asks_waiting} label="requests waiting" /><Now href="/book/manage" n={n.bookings_waiting} label="bookings to answer" /><Now href={`${at}/jobs`} n={n.jobs_open} label="open jobs" /><Now href={`${at}/jobs`} n={priceText(n.unpaid_cents) === "Free" ? "$0" : priceText(n.unpaid_cents) ?? "$0"} label="done, not paid" />
      </ul>
      {fixes > 0 && <p className="notice"><Link href={`${at}/page#fixes`}>{fixes === 1 ? "Somebody suggested a fix" : `${fixes} fixes were suggested`} for your page</Link></p>}
      {page?.goal && <Part id="goal" title="My goal"><p className="font-semibold long-text">{page.goal}</p>{page.goal_count ? <div className="grid gap-1"><div role="progressbar" aria-label="My goal" aria-valuemin={0} aria-valuemax={page.goal_count} aria-valuenow={Math.min(page.goal_done ?? 0, page.goal_count)} className="h-3 overflow-hidden rounded-full bg-soft"><div className="h-full rounded-full bg-teal" style={{ width: `${Math.min(1, (page.goal_done ?? 0) / page.goal_count) * 100}%` }} /></div><p className="text-[15px] text-muted"><span className="num">{page.goal_done ?? 0}</span> of <span className="num">{page.goal_count}</span> jobs done</p></div> : null}</Part>}
      <Part id="next" title="Coming up">{n.coming_up.length === 0 ? <Quiet>Nothing on the calendar yet.</Quiet> : <ul className="grid gap-2">{n.coming_up.map((c, i) => <Row key={i}><p className="font-semibold">{whenText(c.at, c.kind === "booking" ? c.tz : tz)}</p><p className="long-text">{[c.what, c.who, c.horse].filter(Boolean).join(" · ")}</p></Row>)}</ul>}</Part>
      {n.due.length > 0 && <Part id="due" title="Due again" sub="From how often each client needs you."><ul className="grid gap-2">{n.due.map((d) => <Row key={d.id} className="grid-cols-[1fr_auto] items-center"><Link href={`${at}/clients/${d.id}`} className="font-semibold long-text">{d.name}</Link><span className="text-[15px] text-muted">Due {dayText(d.next_on)}</span></Row>)}</ul></Part>}
      <Part id="numbers" title={`Last ${DAYS} days`} sub="How often your page was opened and what people tapped. Your own visits don't count.">
        {seen.length === 0 ? <Quiet>Nobody has opened your page yet. Share its link or its code from the page.</Quiet> : <table className="w-full text-[15.5px]"><thead><tr className="border-b border-line text-left"><th scope="col" className="py-2">What</th><th scope="col" className="py-2 text-right">Now</th><th scope="col" className="py-2 text-right">Than before</th></tr></thead><tbody>{seen.map(([k, label]) => <tr key={k} className="border-b border-line"><td className="py-2">{label}</td><td className="num py-2 text-right font-semibold">{n.now[k] ?? 0}</td><td className="num py-2 text-right text-muted">{change(n.now[k] ?? 0, n.before[k] ?? 0)}</td></tr>)}</tbody></table>}
        <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
          {[["Quotes sent", String(n.quotes_sent)], ["Quotes they said yes to", String(n.quotes_won)], ["Paid jobs", priceText(n.paid_cents) === "Free" ? "$0" : priceText(n.paid_cents)], ["Reviews", starsText(n.rating.stars, n.rating.reviews) ?? "None yet"], ["Followers", String(n.followers)], ["Answer time", n.reply ? REPLY[n.reply] : "Shows after a few answers"]].map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-line py-2"><dt>{k}</dt><dd className="num text-right font-semibold">{v}</dd></div>)}
        </dl>
      </Part>
    </ProFrame>
  );
}
