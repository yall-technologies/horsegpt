import type { Metadata } from "next";
import Link from "next/link";
import { dayShort, longDate, timeIn, ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { Field, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { dollars, facts } from "@core/forms/show";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { MoreBox } from "@core/ui/more-box";
import { agree } from "../actions/agree";
import { AGREEMENT, FIELD, OFFER, PAID_HOW, PER, RUN, wordOf } from "../config/limits";
import { loadMine, type MyJob, type MyOffer, type MyPay } from "../services/load-mine";
import { AgreementFacts } from "./agreement-facts";
import { hoursWords, Name, Part, Row } from "./bits";
import { OfferAnswer } from "./offer-answer";
import { OfferFacts } from "./offer-facts";
import { CrewSwitch, PartFailed, Shell } from "./shell";
import { SumLines } from "./sum-lines";

export const mineMetadata: Metadata = { title: "My own work" };
function OfferCard({ o }: { o: MyOffer }) {
  return (
    <Row>
      <div className="flex flex-wrap items-center gap-2"><Badge tone={o.status === "yes" ? "ok" : "neutral"}>{o.status === "sent" ? "Waiting for your answer" : wordOf(OFFER_MINE, o.status)}</Badge>{o.place && <span>From <Name>{o.place}</Name></span>}</div>
      <OfferFacts o={o} />
      {o.status === "sent" && <OfferAnswer id={o.id} />}
    </Row>
  );
}
const OFFER_MINE = { ...OFFER, yes: "You said yes", no: "You said no" };
function PayRow({ y }: { y: MyPay }) {
  return (
    <Row>
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h4>{longDate(y.from)} to {longDate(y.through)}</h4><span className="text-[19px] font-semibold">{dollars(y.total_cents)}</span></div>
      <p className="text-[15px] text-muted">{facts(wordOf(RUN, y.status), y.status === "paid" && y.paid_on && longDate(y.paid_on), y.status === "paid" && wordOf(PAID_HOW, y.paid_how))}</p>
      <SumLines s={y} />
    </Row>
  );
}
function Stretch({ from, to, tz }: { from: string; to: string | null; tz: string }) {
  const start = ymdIn(from, tz), end = to && ymdIn(to, tz);
  return <>{dayShort(start)}, {timeIn(from, tz)} {to && end ? <>to {end !== start && `${dayShort(end)}, `}{timeIn(to, tz)}</> : <>and not clocked out</>}</>;
}
function Job({ j, tz }: { j: MyJob; tz: string }) {
  const waiting = Number(j.waiting_hours);
  return (
    <Card className="grid gap-4">
      <div className="grid gap-1">
        <h2><Name>{j.place ?? j.name}</Name></h2>
        <p className="text-[15px] text-muted">{facts(j.over && "You don't work here any more", j.rate_cents > 0 && `${dollars(j.rate_cents)} ${wordOf(PER, j.pay_by)}`)}</p>
        {j.housing && <p>{j.housing.name ? <>You live in <Name>{j.housing.name}</Name></> : "Housing comes with this job"}{j.housing.charge_cents > 0 && `, ${dollars(j.housing.charge_cents)} a month`}</p>}
        {j.has_lessons && <p>{Number(j.lessons) === 1 ? "1 lesson" : `${Number(j.lessons)} lessons`} left to take</p>}
      </div>
      {j.held && <p className="rounded-[14px] border border-gold-line bg-gold-soft px-4 py-3">You&apos;re under 18, so what they typed for you isn&apos;t shown here until a parent is linked to your account. If one is linked already, ask them about it.</p>}
      {waiting > 0 && <p className="rounded-[14px] border border-gold-line bg-gold-soft px-4 py-3">{waiting === 1 ? "1 clocked hour is" : `${waiting} clocked hours are`} waiting for a yes from the ones who run the barn.</p>}
      {j.barn_id && !j.over && <p><Link href="/barn/team" className="inline-flex min-h-11 items-center font-semibold underline">Clock in or out</Link></p>}
      {j.fixed.length > 0 && <MoreBox title="Clock times they changed" count={j.fixed.length}><ul className="grid gap-3">{j.fixed.map((x) => <li key={x.id} className="grid gap-1"><span>Now: <Stretch from={x.now_in} to={x.now_out} tz={tz} /></span><span className="text-[15px] text-muted">Before: <Stretch from={x.was_in} to={x.was_out} tz={tz} /></span></li>)}</ul></MoreBox>}
      {j.agreements.map((g) => (
        <div key={`${g.id}-${g.status}`} className="grid gap-3 rounded-[14px] border border-line px-4 py-3">
          <div className="flex flex-wrap items-center gap-2"><h3>Working student agreement</h3><Badge tone={g.status === "agreed" ? "ok" : "neutral"}>{g.status === "sent" ? (j.young ? "Waiting for a parent to sign" : "Waiting for your yes") : wordOf(AGREEMENT, g.status)}</Badge></div>
          <AgreementFacts g={g} />
          {g.status === "sent" && (j.young ? <p>You&apos;re under 18, so a parent signs this one on paper.</p> : (
            <ActionForm action={agree} submit="I agree" hidden={{ id: g.id }}><Field label="Type your name to agree" htmlFor={`agree-${g.id}`}><TextInput id={`agree-${g.id}`} name="name" required maxLength={FIELD.name} autoComplete="name" /></Field></ActionForm>
          ))}
        </div>
      ))}
      <section className="grid gap-3"><h3>Pay</h3>{j.pay.length ? <ul className="grid gap-3">{j.pay.map((y) => <PayRow key={y.id} y={y} />)}</ul> : <p className="text-muted">No pay run yet.</p>}</section>
      {j.work.length > 0 && <MoreBox title="Work that isn't paid yet" count={j.work.length}><ul className="grid gap-2">{j.work.map((w) => <li key={w.id} className="flex justify-between gap-3"><span>{longDate(w.day)}{j.pay_by === "hour" && `: ${hoursWords(w.qty)}`}</span><span>{dollars(w.cents)}</span></li>)}</ul></MoreBox>}
    </Card>
  );
}
async function Body() {
  const [d, tz] = await Promise.all([loadMine(), getTz()]), open = d.offers.filter((o) => o.status === "sent"), old = d.offers.filter((o) => o.status !== "sent");
  return (
    <Shell title="My own work" sub="Job offers, your hours and your pay, from every place that has you on its crew." tab="mine" path="/crew/mine">
      {d.failed && <PartFailed />}
      {!d.failed && !d.offers.length && !d.jobs.length && <EmptyState icon="wallet" title="Nothing here yet" body="When a barn sends you a job offer, or puts you on its crew, your hours and pay show up here." action={{ label: "Look for a job", href: "/jobs" }} />}
      {open.length > 0 && <Part id="offers" title="Job offers"><ul className="grid gap-3">{open.map((o) => <OfferCard key={o.id} o={o} />)}</ul></Part>}
      {d.jobs.map((j) => <Job key={j.id} j={j} tz={tz} />)}
      {old.length > 0 && <MoreBox title="Older offers" count={old.length}><ul className="grid gap-3">{old.map((o) => <OfferCard key={o.id} o={o} />)}</ul></MoreBox>}
    </Shell>
  );
}
export const MinePage = () => <CrewSwitch>{() => <Body />}</CrewSwitch>;
