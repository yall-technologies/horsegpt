import type { Metadata } from "next";
import Link from "next/link";
import { getLines, getOpenChange, getPageState } from "@/lib/data/page-people";
import { OwnerChangeForm } from "@/components/people/owner-change-form";
import { ChangeStatus } from "@/components/people/change-status";
import { FrozenBanner } from "@/components/people/people-lists";
import { SubPage } from "@/components/people/sub-page";
import { ButtonLink, EmptyState } from "@core/ui";
import { horseCtx } from "../services/horse-ctx";
import { ISO_DATE_CHARS, NAME_TEXT, NOTE_TEXT } from "../domain/text-limits";
import { ownershipOn } from "../services/ownership-on";
import { sharesFor } from "../services/shares-for";
import { OwnershipView } from "./ownership-view";

export const sharesMetadata: Metadata = { title: "Change owner shares" };

// Owner share change. Chat links here prefilled: ?said=...&buyer=Jess%20M.&pct=20&from=<line id>.
export async function SharesPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ name?: string; said?: string; buyer?: string; pct?: string; from?: string; sent?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const c = await horseCtx(params, Promise.resolve(sp));
  // Switch-over (spec 6.5): with the switch on, Shares reads and writes the one ownership table.
  const shared = c.ref.startsWith("a-") && (await ownershipOn()) ? await sharesFor("horse", c.ref.slice(2)) : null;
  if (shared) {
    return (
      <SubPage back={c.back} backLabel={`Back to ${c.short}`} title="Owner shares" sub={`Who owns ${c.short}, including companies and partners.`}>
        <OwnershipView horse={c.ref.slice(2)} short={c.short} back={`${c.base}/shares${c.q}`} s={shared} note={{ sent: sp.sent, error: sp.error }} />
      </SubPage>
    );
  }
  const [lines, st, open] = await Promise.all([getLines(c.page), getPageState(c.page), getOpenChange(c.page)]);
  let owners = lines.rows.filter((l) => l.role === "owner" && l.status === "active" && l.share_pct != null)
    .map((l) => ({ id: l.id, name: l.name, share: l.share_pct ?? 0 }));
  // 2.108: the member who added the horse owns all of it until shares are set (no owner line yet). Start the split
  // from them at 100% instead of a dead end that asked them to "add the owners first".
  if (owners.length === 0 && lines.state === "ok" && st.state.my_access === "Full owner") owners = [{ id: "me", name: "You (owner on record)", share: 100 }];
  const pctNum = Number(sp.pct);
  const preset = sp.buyer && Number.isFinite(pctNum) && pctNum > 0 && pctNum <= 100
    ? { newWho: sp.buyer.slice(0, NAME_TEXT), newPct: pctNum, fromId: owners.some((o) => o.id === sp.from) ? sp.from! : null } : undefined;
  const openShare = open.rows.filter((r) => r.kind !== "sale");
  const today = new Date().toISOString().slice(0, ISO_DATE_CHARS);

  let body;
  if (lines.state === "error" || open.state === "error") body = <p role="alert" className="error-box">The owners didn&rsquo;t load. Reload the page to try again.</p>;
  else if (st.state.frozen) body = <FrozenBanner />;
  else if (st.state.my_access !== "Full owner") body = (
    <EmptyState icon="lock" title="Only owners can change shares" body={`Ask an owner of ${c.short} to send the change. You'll get a card to approve if your share changes.`}>
      <ButtonLink href={c.back} variant="secondary">Back to {c.short}</ButtonLink>
    </EmptyState>);
  else if (openShare.length > 0) body = (
    <>
      <p className="notice">A share change is already waiting for answers. Cancel it first to send a different one.</p>
      <ChangeStatus lines={openShare} what={c.short} back={`${c.base}/shares${c.q}`} canCancel />
    </>);
  else if (owners.length === 0) body = (
    <EmptyState icon="profiles" title="No owner shares on file yet"
      body={lines.state === "missing" ? "Shared owners aren't switched on yet. Nothing is lost in the meantime." : `Add the owners of ${c.short} with their shares first.`}>
      {lines.state === "ok" && <ButtonLink href={`${c.base}/new${c.q}${c.q ? "&" : "?"}role=owner`} variant="primary" icon="plus">Add an owner</ButtonLink>}
    </EmptyState>);
  else body = <OwnerChangeForm owners={owners} what={c.short} pageKind="animal" page={c.ref} back={c.back} preset={preset} today={today} />;

  return (
    <SubPage back={c.back} backLabel={`Back to ${c.short}`} title="Change owner shares"
      sub={`Shares of ${c.short} always add up to 100%. Shares are only shown to ${c.short}'s own people.`}>
      {sp.said && (
        <div className="grid gap-3">
          <p className="max-w-[85%] justify-self-end rounded-[22px] bg-soft px-4 py-2.5 long-text"><span className="sr-only">You said: </span>{sp.said.slice(0, NOTE_TEXT)}</p>
          {preset && <p>Here&rsquo;s the change. Check it, then send it. Nothing moves until everyone says yes.</p>}
        </div>
      )}
      {body}
      <p className="text-[15px]">
        Horse that races?{" "}
        <Link href={`${c.base}/shares/racing${c.q}`} className="font-semibold">See or set up its racing partnership</Link>
      </p>
    </SubPage>
  );
}
