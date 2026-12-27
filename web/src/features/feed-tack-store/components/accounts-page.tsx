import "server-only";
import Link from "next/link";
import { TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { choices, dollars, facts } from "@core/forms/show";
import { liveNumbers, liveText } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { Badge, Button, EmptyState } from "@core/ui";
import { MoreBox } from "@core/ui/more-box";
import { sendAllStatements } from "../actions/send-all-statements";
import { FIELD } from "../config/limits";
import { members } from "../data/mine";
import { accountRows } from "../data/store";
import type { AccountRow } from "../domain/types";
import { AccountForm } from "./account-form";
import { CARD, Fact, linkClass, NotLoaded, Part } from "./counter-frame";
import { CounterGate, type Ready } from "./counter-gate";

const One = ({ a }: { a: AccountRow }) => (
  <li className={CARD}>
    <div className="flex flex-wrap items-center gap-2">
      <Link href={`/counter/accounts/${a.id}`} className={`${linkClass} min-w-0 flex-1 text-[17px]`} data-no-translate>{a.name}</Link>
      <span className="text-[18px] font-bold num">{dollars(a.owed_cents)}</span>
    </div>
    <div className="flex flex-wrap gap-2">
      {a.late && <Badge tone="warn">Late</Badge>}{a.over && <Badge tone="warn">Past the limit</Badge>}{a.exempt && <Badge>No sales tax</Badge>}{a.closed && <Badge>Closed</Badge>}
    </div>
    {(a.phone || Number(a.not_billed_cents) > 0) && <p className="text-[15px] text-muted">{facts(a.phone, Number(a.not_billed_cents) > 0 && `${dollars(a.not_billed_cents)} not on a statement yet`)}</p>}
  </li>
);
async function Accounts({ r, q }: { r: Ready; q: string }) {
  if (!(await readLiveFlag("store_house_accounts"))) return <EmptyState icon="clock" title="House accounts are off right now" body="What people owe is still saved. It shows again as soon as it's switched on." />;
  const [rows, people, reasons, { store_terms_days: usual }] = await Promise.all([accountRows(r.shop.id), members(r.shop.id), liveText("store_exempt_reasons"), liveNumbers(["store_terms_days"])]);
  if (rows.failed) return <NotLoaded what="Your accounts" />;
  const shown = rows.rows.filter((a) => a.name.toLowerCase().includes(q.toLowerCase()) || (a.phone ?? "").includes(q));
  const owed = rows.rows.reduce((n, a) => n + Number(a.owed_cents), 0), bill = rows.rows.filter((a) => Number(a.not_billed_cents) > 0).length, late = rows.rows.filter((a) => a.late).length;
  const form = { shop: r.shop.id, people: people.rows, reasons: choices(reasons), usualDays: r.setup.terms_days ?? usual };
  const waiting = people.rows.filter((p) => !p.account_id);
  return (
    <>
      {rows.rows.length > 0 && <dl className={`${CARD} grid-cols-2 sm:grid-cols-3`}><Fact label="Owed to you">{dollars(owed)}</Fact><Fact label="Late">{late}</Fact><Fact label="Not billed yet">{bill}</Fact></dl>}
      {bill > 0 && (r.shop.profile_id
        ? <ActionForm key={bill} action={sendAllStatements} submit="Send all statements" variant="secondary" hidden={{ shop: r.shop.id }}><p className="text-[15px]">Makes one statement for each account with something new on it, and tells the buyers who use HorseGPT.</p></ActionForm>
        : <p className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2"><span>To send statements, tie your shop to a business page first.</span> <Link href="/shop/manage#details" className={linkClass}>Open shop details</Link></p>)}
      <MoreBox key={rows.rows.length} title="Open a new account"><AccountForm {...form} /></MoreBox>
      {rows.rows.length > 0 && <form role="search" className="flex flex-wrap items-end gap-2"><label className="grid min-w-0 flex-1 basis-52 gap-1"><span className="font-semibold">Find an account</span><TextInput name="q" type="search" defaultValue={q} maxLength={FIELD.name} /></label><Button type="submit">Find</Button></form>}
      {!rows.rows.length ? <EmptyState icon="profiles" title="No house accounts yet" body="Open one for a buyer who charges now and pays once a month." />
        : !shown.length ? <p>No account has that name or number.</p>
        : <ul aria-label="House accounts" className="grid gap-3">{shown.map((a) => <One key={a.id} a={a} />)}</ul>}
      {people.failed && <NotLoaded what="The people who picked your store" />}
      {waiting.length > 0 && (
        <Part id="members" title="Picked your store" sub="They have no house account yet.">
          <ul aria-label="People who picked your store" className="grid gap-3">{waiting.map((p) => <li key={p.user_id} className="min-w-0"><MoreBox title={p.name}><AccountForm {...form} member={p.user_id} /></MoreBox></li>)}</ul>
        </Part>
      )}
    </>
  );
}
export async function AccountsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = String((await searchParams).q ?? "").trim().slice(0, FIELD.name);
  return <CounterGate tab="accounts" title="House accounts">{(r) => <Accounts r={r} q={q} />}</CounterGate>;
}
