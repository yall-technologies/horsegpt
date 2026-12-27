import "server-only";
import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { isUuid } from "@core/forms/read";
import { choices, dollars, facts } from "@core/forms/show";
import { liveNumbers, liveText } from "@core/policy/live";
import { Badge, EmptyState } from "@core/ui";
import { MoreBox } from "@core/ui/more-box";
import { sendStatement } from "../actions/send-statement";
import { entries, members, statements } from "../data/mine";
import { accountFacts, accountRows } from "../data/store";
import { AccountForm } from "./account-form";
import { CARD, Fact, linkClass, NotLoaded, Part } from "./counter-frame";
import { CounterGate, type Ready } from "./counter-gate";
import { EntryList } from "./entry-list";
import { PayForm } from "./pay-form";
import { StatementList, StatementPaper } from "./statement-part";

async function One({ r, id, statement }: { r: Ready; id: string; statement?: string }) {
  const [list, known, people, lines, papers, reasons, { store_terms_days: usual }] = await Promise.all([
    accountRows(r.shop.id), accountFacts(r.shop.id), members(r.shop.id), entries(id), statements(id), liveText("store_exempt_reasons"), liveNumbers(["store_terms_days"]),
  ]);
  if (list.failed || known.failed) return <NotLoaded what="This account" />;
  const a = known.rows.find((x) => x.id === id), sum = list.rows.find((x) => x.id === id);
  if (!a || !sum) return <EmptyState icon="profiles" title="That account isn't here" action={{ label: "See all accounts", href: "/counter/accounts" }} />;
  const base = `/counter/accounts/${id}`, paper = papers.rows.find((s) => s.id === statement);
  if (paper) return <StatementPaper s={paper} shop={r.shop.name} name={a.name} address={a.address} pay={r.shop.how_to_pay} back={base} />;
  const count = lines.rows.length, unbilled = Number(sum.not_billed_cents);
  return (
    <>
      <div className="grid gap-2"><p><Link href="/counter/accounts" className={linkClass}>All accounts</Link></p><h2 className="text-[22px] long-text" data-no-translate>{a.name}</h2>
        <p className="text-[15px] text-muted long-text">{facts(sum.member && `On HorseGPT as ${sum.member}`, a.phone, a.email)}</p>
        <div className="flex flex-wrap gap-2">{sum.late && <Badge tone="warn">Late</Badge>}{sum.over && <Badge tone="warn">Past the limit</Badge>}{sum.exempt && a.exempt_reason && <Badge>{`No sales tax: ${a.exempt_reason}`}</Badge>}{sum.closed && <Badge>Closed</Badge>}</div></div>
      <dl className={`${CARD} grid-cols-2 sm:grid-cols-3`}><Fact label={Number(sum.owed_cents) < 0 ? "Paid ahead" : "Owes now"}>{dollars(Math.abs(Number(sum.owed_cents)))}</Fact><Fact label="Not on a statement yet">{dollars(unbilled)}</Fact><Fact label="Limit">{a.limit_cents === null ? "None" : dollars(a.limit_cents)}</Fact></dl>
      <MoreBox key={`pay-${count}`} title="Write down a payment"><PayForm account={id} kind="payment" /></MoreBox>
      <MoreBox key={`credit-${count}`} title="Give a credit"><PayForm account={id} kind="credit" /></MoreBox>
      <Part id="statements" title="Statements">
        {unbilled > 0 && (r.shop.profile_id ? <ActionForm key={unbilled} action={sendStatement} submit="Make a statement now" variant="secondary" hidden={{ account: id }} />
          : <p><span>To make statements, tie your shop to a business page first.</span> <Link href="/shop/manage#details" className={linkClass}>Open shop details</Link></p>)}
        {papers.failed ? <NotLoaded what="The statements" /> : <StatementList rows={papers.rows} base={base} today={r.today} />}
      </Part>
      <Part id="lines" title="Charges and payments">{lines.failed ? <NotLoaded what="The charges" /> : <EntryList rows={lines.rows} today={r.today} store />}</Part>
      <MoreBox title="Change this account"><AccountForm shop={r.shop.id} a={a} used={count > 0} people={people.rows} reasons={choices(reasons)} usualDays={r.setup.terms_days ?? usual} /></MoreBox>
    </>
  );
}
export async function AccountPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ statement?: string }> }) {
  const [{ id }, { statement }] = await Promise.all([params, searchParams]);
  return <CounterGate tab="accounts" title="House account">{(r) => isUuid(id) ? <One r={r} id={id} statement={statement} /> : <EmptyState icon="profiles" title="That account isn't here" action={{ label: "See all accounts", href: "/counter/accounts" }} />}</CounterGate>;
}
