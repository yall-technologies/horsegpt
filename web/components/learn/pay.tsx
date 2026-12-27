import Link from "next/link";
import { Badge, Card, Icon, buttonClass } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { setPrice } from "@/app/(app)/learn/actions";
import { learnProblemText, money, monthlyWords, priceChip, priceProblemText } from "@features/plans-billing";
import type { Paywall } from "@/lib/data/learn";

// Paid Learn content: price chip, gate card, the creator's price form, the member's cancel button.

export function PriceChip({ access, cents, locked }: { access?: string; cents?: number | null; locked?: boolean }) {
  const t = priceChip(access, cents);
  if (!t) return null;
  return <Badge tone={access === "members" ? "teal" : "gold"}>{locked && <Icon name="lock" size={13} />}{t}</Badge>;
}

export function TestModeNote() {
  return process.env.STRIPE_MODE === "test" ? <p className="text-[14.5px] text-muted">Test mode: no real card is charged.</p> : null;
}

// Shown in place of the content when the member has not unlocked it.
export function GateCard({ kind, id, title, pay, back, problem }:
  { kind: "course" | "video"; id: string; title: string; pay: Paywall; back: string; problem?: string }) {
  const problemText = learnProblemText(problem);
  const hidden = (
    <>
      <input type="hidden" name="back" value={back} />
    </>
  );
  return (
    <Card className="grid gap-3 border-gold-line bg-gold-soft">
      <h2 className="flex items-center gap-2"><Icon name="lock" size={20} />{pay.access === "members" ? "For members of this creator" : "Buy to unlock"}</h2>
      <p className="long-text"><span className="font-semibold">{title}</span>{pay.creator_name ? ` by ${pay.creator_name}` : ""}</p>
      {problemText && !(problem === "nocards" && !pay.takes_cards) && <p role="alert" className="error-box">{problemText}</p>}
      {pay.takes_cards && pay.access === "paid" && pay.price_cents != null && (
        <form action="/api/learn/buy" method="post" className="grid gap-2">
          <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />{hidden}
          <p className="text-[22px] font-bold">{money(pay.price_cents)} <span className="text-[15px] font-normal text-muted">one time, yours to keep</span></p>
          <button type="submit" className={buttonClass("primary", "md", "w-full sm:w-auto sm:justify-self-start")}>Buy for {money(pay.price_cents)}</button>
        </form>
      )}
      {pay.takes_cards && pay.access === "members" && pay.creator_id && pay.membership_cents != null && (
        <form action="/api/learn/join" method="post" className="grid gap-2">
          <input type="hidden" name="creator" value={pay.creator_id} />{hidden}
          <p className="text-[15.5px]">This is included when you join {pay.creator_name ?? "the creator"}&rsquo;s membership. You can cancel any time.</p>
          <button type="submit" className={buttonClass("primary", "md", "w-full sm:w-auto sm:justify-self-start")}>
            Join {pay.creator_name ?? "the"}&rsquo;s membership {monthlyWords(pay.membership_cents)}
          </button>
        </form>
      )}
      {pay.access === "members" && pay.membership_cents == null && <p>This creator isn&rsquo;t taking new members right now.</p>}
      {!pay.takes_cards && !(pay.access === "members" && pay.membership_cents == null) && <p>This creator can&rsquo;t take cards right now, so this can&rsquo;t be bought yet.</p>}
      <TestModeNote />
    </Card>
  );
}

// For a member who unlocked a members-only item by joining: a way out.
export function MembershipBar({ pay, back, left }: { pay: Paywall; back: string; left?: boolean }) {
  if (left) return <p role="status" className="notice">Your membership is canceled.</p>;
  if (pay.access !== "members" || !pay.unlocked || pay.is_creator || pay.bought || !pay.creator_id) return null;
  return (
    <form action="/api/learn/cancel" method="post" className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-side p-3">
      <input type="hidden" name="creator" value={pay.creator_id} /><input type="hidden" name="back" value={back} />
      <p className="flex-1 text-[15px]">You&rsquo;re a member of {pay.creator_name ?? "this creator"}{pay.membership_cents != null ? ` (${monthlyWords(pay.membership_cents)})` : ""}.</p>
      <ConfirmButton label="Cancel membership" confirmLabel="Tap again to cancel" className={buttonClass("secondary", "sm")} />
    </form>
  );
}

// For the creator: Free / one-time price / members only.
export function PriceForm({ kind, id, pay, back, saved, problem }:
  { kind: "course" | "video"; id: string; pay: Paywall | null; back: string; saved?: boolean; problem?: string }) {
  const access = pay?.access ?? "free";
  const dollars = pay?.price_cents != null ? String(pay.price_cents / 100) : "";
  const f = `price-${kind}`;
  return (
    <details className="rounded-[16px] border border-line bg-card" open={Boolean(problem) || Boolean(saved)}>
      <summary className="flex min-h-14 cursor-pointer items-center gap-2 px-4 font-semibold">
        Price<PriceChip access={access} cents={pay?.price_cents} />
        {!pay || access === "free" ? <span className="text-[14.5px] font-normal text-muted">Free for everyone</span> : null}
      </summary>
      <form action={setPrice} className="grid gap-3 border-t border-line p-4">
        <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={back} />
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[15px] font-semibold">Who pays</legend>
          {([["free", "Free for everyone"], ["paid", "One-time price"], ["members", "Members only (included in your monthly membership)"]] as const).map(([v, l]) => (
            <label key={v} className="flex min-h-11 items-center gap-3">
              <input type="radio" name="access" value={v} defaultChecked={access === v} className="h-6 w-6 shrink-0 accent-[var(--color-teal)]" />{l}
            </label>
          ))}
        </fieldset>
        <div className="field">
          <label htmlFor={`${f}-p`}>One-time price in dollars</label>
          <input id={`${f}-p`} name="price" inputMode="decimal" className="input" placeholder="15" defaultValue={dollars} />
        </div>
        {kind === "course" && <p className="text-[14.5px] text-muted">The first lesson stays a free preview, so people can see what they are buying.</p>}
        <p className="text-[14.5px] text-muted">Members only needs a monthly membership price. Set it on <Link href="/learn/earnings">your earnings page</Link>.</p>
        {problem && <p role="alert" className="error-box">{priceProblemText(problem)}</p>}
        {saved && <p role="status" className="notice">Saved.</p>}
        <button type="submit" className={buttonClass("primary", "md", "justify-self-start")}>Save price</button>
      </form>
    </details>
  );
}
