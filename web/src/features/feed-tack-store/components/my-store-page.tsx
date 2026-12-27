import "server-only";
import Link from "next/link";
import type { ReactNode } from "react";
import { TextInput } from "@/components/care/fields";
import { shortDate, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { addDay, firstDay } from "@core/forms/days";
import { dollars, facts } from "@core/forms/show";
import { readLiveFlag } from "@core/policy/live-flag";
import { Badge, Button, ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { AppSwitch } from "@core/ui/app-switch";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { iAmUnder18, type Shop } from "@features/marketplace/server";
import { leaveStore } from "../actions/leave-store";
import { FIELD, NEXT_FIRST, SPECIAL_WORDS } from "../config/limits";
import { entries, findStores, myAccount, mySpecials, pickedStore, repeats, statements } from "../data/mine";
import { sizes, zones } from "../data/store";
import { CARD, Fact, linkClass, NotLoaded, Part } from "./counter-frame";
import { EntryList } from "./entry-list";
import { PickStore } from "./pick-store";
import { RepeatsPart } from "./repeats-part";
import { StatementList, StatementPaper } from "./statement-part";

type Query = { q?: string; statement?: string };
const Frame = ({ title, sub, action, children }: { title: string; sub?: string; action?: ReactNode; children: ReactNode }) => (
  <div className="mx-auto grid w-full min-w-0 max-w-[960px] grid-cols-[minmax(0,1fr)] content-start gap-5"><div className="no-print min-w-0"><PageHeader title={title} sub={sub} action={action} /></div>{children}</div>
);
const Find = ({ q }: { q: string }) => <form role="search" className="flex flex-wrap items-end gap-2"><label className="grid min-w-0 flex-1 basis-52 gap-1"><span className="font-semibold">Find a store by name</span><TextInput name="q" type="search" defaultValue={q} maxLength={FIELD.name} /></label><Button type="submit">Find</Button></form>;

async function Stores({ q, not }: { q: string; not?: string }) {
  const found = await findStores(q), rows = found.rows.filter((s) => s.id !== not);
  return (
    <>
      <Find q={q} />
      {found.failed ? <NotLoaded what="The stores" />
        : !rows.length ? <EmptyState icon="farm" title={q ? "No store has that name" : "No stores here yet"} body="Ask your feed store to open a shop on HorseGPT. You can still order from any shop." action={{ label: "See shops", href: "/shop" }} />
        : <ul aria-label="Stores" className="grid gap-3">{rows.map((s) => <li key={s.id} className={CARD}><Link href={`/shop/${s.id}`} className={`${linkClass} text-[17px]`} data-no-translate>{s.name}</Link>{s.about && <p className="line-clamp-3 text-[15px] long-text">{s.about}</p>}<PickStore shop={s.id} shown submit="Make this my store" /></li>)}</ul>}
    </>
  );
}
async function Mine({ store, shown, asked }: { store: Shop; shown: boolean; asked: Query }) {
  const [{ account, failed }, special, list, goods, areas, minor, timer, deliver, order, tz] = await Promise.all([
    myAccount(store.id), mySpecials(store.id), repeats(store.id), sizes(store.id), zones(store.id), iAmUnder18(), readLiveFlag("store_timer"), readLiveFlag("store_deliveries"), readLiveFlag("store_member_orders"), getTz(),
  ]);
  const [papers, lines] = account ? await Promise.all([statements(account.account_id), entries(account.account_id)]) : [null, null];
  const today = todayIn(tz), owed = Number(account?.owed_cents ?? 0), paper = papers?.rows.find((s) => s.id === asked.statement);
  if (paper && account) return <StatementPaper s={paper} shop={store.name} name={account.name} address={null} pay={store.how_to_pay} back="/my-store" />;
  const choices = { shop: store.id, sizes: goods.rows, areas: deliver ? areas.rows : [], pickup: store.pickup, account: Boolean(account && !account.closed && !minor), adult: !minor, timer, next: addDay(firstDay(today, new Date()), NEXT_FIRST) };
  return (
    <>
      {!store.open && <p className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2">The store is closed to orders right now.</p>}
      <nav aria-label="At this store" className="flex flex-wrap gap-x-5"><Link href="/shop/orders" className={linkClass}>My orders</Link><Link href="/barn/stock" className={linkClass}>My feed and supply stock</Link></nav>
      <Part id="account" title="My house account">
        {failed ? <NotLoaded what="Your account" /> : !account ? <p className="text-muted">You don&apos;t have one here. Ask the store to open it.</p> : (
          <>
            <dl className={`${CARD} grid-cols-2`}><Fact label={owed < 0 ? "Paid ahead" : "You owe"}>{dollars(Math.abs(owed))}</Fact><Fact label="Limit">{account.limit_cents === null ? "None" : dollars(account.limit_cents)}</Fact></dl>
            {account.exempt && <p>You pay no sales tax here.</p>}{account.closed && <p className="font-semibold">This account is closed to new charges.</p>}
            {owed > 0 && store.how_to_pay && <p className="whitespace-pre-line long-text"><span className="font-semibold">How to pay:</span> {store.how_to_pay}</p>}
            {papers?.failed ? <NotLoaded what="Your statements" /> : <StatementList rows={papers?.rows ?? []} base="/my-store" today={today} />}
            <MoreBox title="Charges and payments">{lines?.failed ? <NotLoaded what="The charges" /> : <EntryList rows={lines?.rows ?? []} today={today} store={false} />}</MoreBox>
          </>
        )}
      </Part>
      {(special.failed || special.rows.length > 0) && (
        <Part id="special" title="Ordered in for me">
          {special.failed ? <NotLoaded what="Your special orders" /> : <ul aria-label="Ordered in for me" className="grid gap-3">{special.rows.map((x) => <li key={x.id} className={CARD}><div className="flex flex-wrap items-center gap-2"><h3 className="min-w-0 flex-1 basis-40 text-[17px] long-text">{x.qty > 1 && `${x.qty} × `}{x.what}</h3><Badge tone={x.status === "arrived" ? "ok" : "neutral"}>{SPECIAL_WORDS[x.status]}</Badge></div><p className="text-[15px] text-muted">{facts(`${dollars(x.price_cents * x.qty)} before tax`, x.deposit_cents > 0 && `${dollars(x.deposit_cents)} deposit paid`, x.due_on && `due ${shortDate(x.due_on, today)}`)}</p></li>)}</ul>}
        </Part>
      )}
      <Part id="repeat" title="Repeat orders">
        {!order ? <p>Ordering from stores is off right now. What you saved is kept.</p> : list.failed || goods.failed || areas.failed ? <NotLoaded what="Your repeat orders" /> : <RepeatsPart rows={list.rows} c={choices} today={today} />}
      </Part>
      <Part id="change" title="My store">
        <MoreBox title="Whether the store's page shows my name"><PickStore shop={store.id} shown={shown} submit="Save" /></MoreBox>
        <MoreBox title="Pick another store" ><Stores q="" not={store.id} /></MoreBox>
        <SureForm action={leaveStore} hidden={{}} label="Stop using this store" sure="Tap again to stop" />
      </Part>
    </>
  );
}
async function Body({ asked }: { asked: Query }) {
  const { store, shown, failed, userId } = await pickedStore();
  if (!userId) return <Frame title="My store"><EmptyState icon="farm" title="Sign in to see your store" action={{ label: "Sign in", href: "/signin" }} /></Frame>;
  if (failed) return <Frame title="My store"><NotLoaded what="Your store" /></Frame>;
  if (!store || asked.q !== undefined) return <Frame title="My store" sub="Pick the feed and tack store you buy from."><Stores q={String(asked.q ?? "").trim().slice(0, FIELD.name)} /></Frame>;
  return <Frame title="My store" sub={store.name} action={<ButtonLink href={`/shop/${store.id}`} variant="primary">Shop here</ButtonLink>}><Mine store={store} shown={shown} asked={asked} /></Frame>;
}
export async function MyStorePage({ searchParams }: { searchParams: Promise<Query> }) {
  const asked = await searchParams;
  return <AppSwitch on="app_countertop" name="CounterTop">{() => <Body asked={asked} />}</AppSwitch>;
}
