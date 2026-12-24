import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { getNeedsMe, type NeedsItem } from "@/lib/data/page-people";
import { answerItem } from "@/lib/data/people";
import { sameHorseAsks } from "@/lib/data/same-horse";
import { pct, roleName } from "@/lib/people";
import { getMe } from "@core/supabase/server";
import { Button, Card, EmptyState, PageHeader } from "@core/ui";
import { SameHorseCard } from "@/components/entities/same-horse-card";
import { Flash } from "@/components/people/flash";
import { PartyMark } from "@/components/people/party-mark";

export const metadata: Metadata = { title: "Invites and requests" };

// One place for every yes (R8, R14, R23): invites, share changes, parent permission, requests to join a page, sales.
// Decline is one tap and needs no reason. Silence never hands a page over.
export default async function NeedsYou({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const { msg } = await searchParams;
  const me = await getMe();
  const [items, horses] = await Promise.all([getNeedsMe(), me ? sameHorseAsks(me.userId) : null]);
  const asks = horses?.rows ?? [];
  const n = items.rows.length + asks.length;
  return (
    <div className="mx-auto grid w-full max-w-[720px] gap-4">
      <PageHeader title="Invites and requests" sub={n ? `${n} ${n === 1 ? "thing" : "things"} to answer` : "Invites, share changes and requests you need to answer."} />
      <Flash msg={msg} />
      {items.state === "error" ? (
        <p role="alert" className="error-box">This list didn&rsquo;t load. It may be a weak signal. <Link href="/needs-you">Reload</Link> to try again.</p>
      ) : n === 0 ? horses?.state !== "error" && (
        <EmptyState icon="check" title="Nothing needs you right now"
          body={items.state === "missing"
            ? "Invites and approvals for shared horses and pages aren't switched on yet. They will show here."
            : "When someone adds you to a horse or page, or a change needs your yes, it shows here and in chat."} />
      ) : (
        <ul className="grid gap-3">
          {items.rows.map((it) => <li key={it.id}><Item it={it} /></li>)}
          {asks.map((a) => <li key={`${a.mine}-${a.other}`}><SameHorseCard ask={a} /></li>)}
        </ul>
      )}
      {horses?.state === "error" && <p role="alert" className="error-box">Questions about your horses didn&rsquo;t load. <Link href="/needs-you">Reload</Link> to try again.</p>}
    </div>
  );
}

function pageHref(it: NeedsItem) {
  return it.page_kind === "profile" ? `/profiles/${encodeURIComponent(it.page_ref)}` : `/horses/${encodeURIComponent(it.page_ref)}?name=${encodeURIComponent(it.page_name)}&tab=people`;
}

function daysLeft(iso: string | null) {
  if (!iso) return null;
  const d = Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000);
  return d <= 0 ? "Answer today" : `${d} ${d === 1 ? "day" : "days"} left to answer`;
}

function copy(it: NeedsItem): { who: string; kind: "person" | "business"; title: ReactNode; sub: string; no: string; yes: string; noAnswer: "no" | "later"; foot?: string } {
  const page = <Link href={pageHref(it)}>{it.page_name}</Link>;
  const role = it.role ? roleName(it.role).toLowerCase() : "listed";
  const from = it.from_name ?? "Someone";
  switch (it.kind) {
    case "parent":
      return { who: it.subject_name ?? "?", kind: "person", title: <>Ask a parent: {it.subject_name} wants to be listed as {page}&rsquo;s {role}</>,
        sub: `You manage ${it.subject_name}'s account.`, no: "Not now", yes: "Allow", noAnswer: "later" };
    case "access_request":
      return { who: from, kind: "person", title: <>{from} asked to {it.role === "manager" ? "manage" : `join as ${role} on`} {page}</>,
        sub: [it.message ? `Says: ${it.message}` : null, daysLeft(it.answer_by)].filter(Boolean).join(" · "),
        no: "Decline", yes: `Approve as ${it.access ?? "Can view"}`, noAnswer: "no",
        foot: `If nobody answers, HorseGPT staff look at ${from}'s proof. Silence never hands a page over.` };
    case "business_invite":
      return { who: it.for_name ?? "?", kind: "business", title: <>Invite for {it.for_name}</>,
        sub: `${roleName(it.role ?? "")} of ${it.page_name} · any ${it.for_name} admin can accept`, no: "Decline", yes: `Accept for ${it.for_name}`, noAnswer: "no" };
    case "share_change":
      return { who: from, kind: "person", title: <>{from} sent an owner change for {page}</>,
        sub: it.message ?? (it.share_pct != null ? `Your share after: ${pct(it.share_pct)}` : "Your share changes"), no: "Decline", yes: "Approve", noAnswer: "no" };
    case "sale":
      return { who: from, kind: "person", title: <>{from} asked you to sign the sale of {page}</>,
        sub: it.message ?? `To ${it.subject_name ?? "the buyer"}. Nothing changes until every owner and the buyer say yes.`, no: "Decline", yes: "Sign", noAnswer: "no" };
    default:
      return { who: from, kind: "person", title: <>{from} added you as {it.role === "owner" ? "an owner" : `the ${role}`} of {page}</>,
        sub: [it.share_pct != null ? pct(it.share_pct) : null, it.access ? `You'd be ${it.access}` : null, it.message].filter(Boolean).join(" · "),
        no: "Decline", yes: "Accept", noAnswer: "no" };
  }
}

function Item({ it }: { it: NeedsItem }) {
  const c = copy(it);
  return (
    <Card className="grid gap-3">
      <div className="flex items-start gap-3">
        <PartyMark name={c.who} kind={c.kind} />
        <div className="grid min-w-0 gap-0.5">
          <p className="font-semibold leading-snug long-text">{c.title}</p>
          {c.sub && <p className="text-[14.5px] text-muted tabular-nums long-text">{c.sub}</p>}
        </div>
      </div>
      <form action={answerItem} className="grid gap-2 sm:grid-cols-2">
        <input type="hidden" name="item" value={it.id} />
        <input type="hidden" name="item_kind" value={it.kind} />
        <input type="hidden" name="back" value="/needs-you" />
        <Button type="submit" name="answer" value={c.noAnswer} className="whitespace-normal!">{c.no}</Button>
        <Button type="submit" name="answer" value="yes" variant="primary" className="whitespace-normal! text-center leading-tight">{c.yes}</Button>
      </form>
      {c.foot && <p className="text-[14px] text-muted">{c.foot}</p>}
    </Card>
  );
}
