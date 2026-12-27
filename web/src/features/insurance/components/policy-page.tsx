import Link from "next/link";
import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { isUuid } from "@core/forms/read";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { Badge } from "@core/ui/badge";
import { ErrorState } from "@core/ui/error-state";
import { ActButton, inBook } from "@features/money";
import { horseNames } from "@features/money/server";
import { longDate, todayIn } from "@/lib/care-dates";
import { policyDropAction } from "../actions/policy-drop-action";
import { bookOfPolicy } from "../data/book-of";
import { openClocks } from "../data/clocks";
import { formChoices } from "../data/form-choices";
import { policiesOfBook } from "../data/policies";
import { nameOf, type Choice, type Claim, type Policy } from "../domain/policy";
import { ClaimBadge } from "./claim-badge";
import { ClaimSheet } from "./claim-form";
import { ClockForm } from "./clock-form";
import { ClockList } from "./clock-list";
import { CoverFrame } from "./cover-frame";
import { CoverGate } from "./cover-gate";
import { amount, CallLine, Fact, Own } from "./facts";
import { PolicyBadges } from "./policy-badges";
import { PolicySheet } from "./policy-form";
import { ValueCheck, valueKind } from "./value-check";

function PolicyFacts({ policy: p, horse, agent, paper }: { policy: Policy; horse: string | null; agent: { name: string; slug: string } | null; paper: string | null }) {
  return (
    <dl className="grid gap-1 sm:grid-cols-2">
      <Fact label="Starts">{p.starts && longDate(p.starts)}</Fact>
      <Fact label="Ends">{p.ends && longDate(p.ends)}</Fact>
      <Fact label="Horse">{horse && <Own>{horse}</Own>}</Fact>
      <Fact label="Policy number">{p.number && <Own>{p.number}</Own>}</Fact>
      <Fact label="Covers up to">{amount(p.coversCents)}</Fact>
      <Fact label="Deductible">{amount(p.deductibleCents)}</Fact>
      <Fact label="Premium">{amount(p.premiumCents)}</Fact>
      <Fact label="Hours to tell them">{p.noticeHours !== null && <span className="num">{p.noticeHours}</span>}</Fact>
      <Fact label="Agent">{p.agent && <Own>{p.agent}</Own>}</Fact>
      <Fact label="Agent on HorseGPT">{agent && <Link href={`/p/${agent.slug}`} data-no-translate>{agent.name}</Link>}</Fact>
      <Fact label="Paper">{p.paperId && paper && <Link href={`/uploads/${p.paperId}`} data-no-translate>{paper}</Link>}</Fact>
    </dl>
  );
}
function Covers({ policy, covers }: { policy: Policy; covers: Choice[] }) {
  if (!policy.covers.length) return null;
  return (
    <section aria-label="Extra cover" className="grid gap-2">
      <h2 className="text-[19px]">Extra cover</h2>
      <ul className="grid gap-1">
        {policy.covers.map((c) => <li key={c.key} className="flex flex-wrap gap-x-3 border-b border-line py-2"><span className="font-semibold">{nameOf(covers, c.key)}</span>{amount(c.limitCents)}{c.note && <span className="long-text text-muted" data-no-translate>{c.note}</span>}</li>)}
      </ul>
    </section>
  );
}
function Claims({ claims, add }: { claims: Claim[]; add: React.ReactNode }) {
  return (
    <section aria-label="Claims" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-[19px]">Claims</h2>{add}</div>
      {claims.length === 0 ? <p className="text-muted">No claims written down.</p> : (
        <ul className="grid gap-2">
          {claims.map((c) => (
            <li key={c.id} className="grid gap-1 rounded-[14px] border border-line bg-card px-4 py-3">
              <p className="flex flex-wrap items-center gap-2"><span className="num text-muted">{longDate(c.day)}</span><ClaimBadge status={c.status} /></p>
              <p className="long-text" data-no-translate>{c.what}</p>
              <p><Link href={`/insurance/claims/${c.id}`} className="inline-flex min-h-12 items-center font-semibold">Open claim and packet<span className="sr-only" data-no-translate>: {c.what}</span></Link></p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function OnePolicy({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const got = isUuid(id) ? await bookOfPolicy(id) : null;
  if (!got) notFound();
  const { book } = got, back = { href: inBook("/insurance", book), label: "All policies" };
  const { state, policies: [policy] } = await policiesOfBook(book, id);
  if (state !== "ok") return <CoverFrame title="Insurance" back={back}><ErrorState title="Insurance didn't load." body="It may be a weak signal. Reload the page to try again." /></CoverFrame>;
  if (!policy) notFound();
  const tz = await getTz(), today = todayIn(tz);
  const [choices, names, { clocks, failed, now }, clockOn, numbers] = await Promise.all([
    formChoices(book, policy), horseNames(book), openClocks([id]), readLiveFlag("insurance_clock"), liveNumbers(["money_policy_remind_days", "insurance_notice_hours"] as const),
  ]);
  const { claims, ...values } = policy, kind = nameOf(choices.kinds, policy.kind), name = policy.company || kind, ended = policy.ends !== null && policy.ends < today;
  return (
    <CoverFrame title={name} back={back} sub={<span className="flex flex-wrap gap-2"><PolicyBadges policy={policy} kind={policy.company ? kind : null} today={today} soonDays={numbers.money_policy_remind_days} />{policy.showInsured && policy.horseId && !ended && choices.badge && <Badge tone="ok">Insured shows on the horse&apos;s page</Badge>}</span>}>
      <ClockList clocks={clocks} failed={failed} now={now} tz={tz} policies={[policy]} names={names} kinds={choices.kinds} />
      <div className="flex flex-wrap items-start gap-3">
        <CallLine phone={policy.claimPhone} />
        {clockOn && !ended && <ClockForm policyId={id} hours={policy.noticeHours ?? numbers.insurance_notice_hours} about={name} />}
      </div>
      <PolicyFacts policy={policy} horse={policy.horseId ? names.get(policy.horseId) ?? null : null} agent={choices.agents.find((a) => a.id === policy.agentPageId) ?? null} paper={choices.papers.find((p) => p.id === policy.paperId)?.title ?? null} />
      {policy.notes && <p className="long-text whitespace-pre-line text-muted" data-no-translate>{policy.notes}</p>}
      <Covers policy={policy} covers={choices.covers} />
      <Claims claims={claims} add={<ClaimSheet policyId={id} today={today} about={name} />} />
      {policy.horseId && policy.coversCents !== null && valueKind(policy.kind) && <ValueCheck horseId={policy.horseId} insuredCents={policy.coversCents} />}
      <div className="flex flex-wrap items-start gap-2 border-t border-line pt-4">
        <PolicySheet policy={values} barnId={book.barnId} choices={choices} about={name} />
        <ActButton action={policyDropAction} fields={{ id }} label="Remove policy" sure="Tap again to remove it and its claims" about={name} next={back.href} />
      </div>
    </CoverFrame>
  );
}

export function PolicyPage({ params }: { params: Promise<{ id: string }> }) {
  return <CoverGate>{() => <OnePolicy params={params} />}</CoverGate>;
}
