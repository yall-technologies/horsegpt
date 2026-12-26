import type { Metadata } from "next";
import Link from "next/link";
import { getLines, getOpenChange, getPageState } from "@/lib/data/page-people";
import { SellForm } from "@/components/people/sell-form";
import { ChangeStatus } from "@/components/people/change-status";
import { Flash } from "@/components/people/flash";
import { FrozenBanner } from "@/components/people/people-lists";
import { SubPage } from "@/components/people/sub-page";
import { ButtonLink, EmptyState } from "@core/ui";
import { horseCtx } from "../ctx";

export const metadata: Metadata = { title: "Sell or hand over" };

export default async function Sell({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ name?: string; msg?: string }>;
}) {
  const sp = await searchParams;
  const c = await horseCtx(params, Promise.resolve(sp));
  const [lines, st, open] = await Promise.all([getLines(c.page), getPageState(c.page), getOpenChange(c.page)]);
  const owners = lines.rows.filter((l) => l.role === "owner" && l.status === "active")
    .map((l) => ({ id: l.id, name: l.name, kind: l.party_kind, share: l.share_pct }));
  const sale = open.rows.filter((r) => r.kind === "sale");
  const here = `${c.base}/sell${c.q}`;
  const s = st.state;

  let body;
  if (lines.state === "error" || open.state === "error") body = <p role="alert" className="error-box">The owners didn&rsquo;t load. Reload the page to try again.</p>;
  else if (sale.length > 0) body = (
    <>
      <p className="notice">Sent. Nothing changes until everyone below says yes. Any seller can cancel until then.</p>
      <ChangeStatus lines={sale} what={c.short} back={here} canCancel={s.my_access === "Full owner"} />
    </>);
  else if (s.frozen) body = <FrozenBanner />;
  else if (s.my_access !== "Full owner") body = (
    <EmptyState icon="lock" title="Only owners can sell" body={`A sale needs every owner of ${c.short} and the buyer to say yes.`}>
      <ButtonLink href={c.back} variant="secondary">Back to {c.short}</ButtonLink>
    </EmptyState>);
  else if (s.cooldown_until) body = (
    <EmptyState icon="clock" title="New owners wait before selling" body={`You became an owner recently. You can sell or remove owners after ${s.cooldown_until}.`}>
      <ButtonLink href={c.back} variant="secondary">Back to {c.short}</ButtonLink>
    </EmptyState>);
  else if (owners.length === 0) body = (
    <EmptyState icon="profiles" title="No owners on file yet"
      body={lines.state === "missing" ? "Sales aren't switched on yet. Nothing is lost in the meantime." : `List the owners of ${c.short} first. Every owner signs a sale.`} />);
  else body = <SellForm owners={owners} what={c.short} page={c.ref} back={here} sharesHref={`${c.base}/shares${c.q}`} today={new Date().toISOString().slice(0, 10)} leaseOpen={s.lease_open} lien={s.lien_on_file} />;

  return (
    <SubPage back={c.back} backLabel={`Back to ${c.short}`} title={`Sell or hand over ${c.short}`}
      sub="Every selling owner and the buyer say yes. HorseGPT records the sale; it never handles money or sells shares.">
      <Flash msg={sp.msg} />
      {body}
      <p><Link href={`${c.base}/sell/paper${c.q}`} className="inline-flex min-h-12 items-center font-semibold underline">Print a bill of sale to sign</Link></p>
    </SubPage>
  );
}
