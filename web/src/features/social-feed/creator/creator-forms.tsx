"use client";
import { useActionState, type ReactNode } from "react";
import { buttonClass } from "@core/ui";
import { CAP_LINE, CAP_LONG, CAP_MONEY, CAP_NAME, CAP_REF, CAP_WORD } from "../config/caps";
import { GIFT_AMOUNTS, money } from "../domain/community";
import { creatorAction, giftAction, type CreatorState } from "./creator-actions";

// Forms for Fan Club, hype, labels, links and gifts (W40). Every one says what happened in plain words.
function Said({ s }: { s: CreatorState }) {
  return s.error ? <p role="alert" className="basis-full text-[14.5px] text-error">{s.error}</p> : s.done ? <p role="status" className="basis-full text-[14.5px]">{s.done}</p> : null;
}
function Form({ what, hidden, children, className, gift }: { what: string; hidden?: Record<string, string>; children: (pending: boolean) => ReactNode; className?: string; gift?: boolean }) {
  const [s, run, pending] = useActionState<CreatorState, FormData>(gift ? giftAction : creatorAction, {});
  return (
    <form action={run} className={className ?? "flex flex-wrap items-center gap-2"}>
      <input type="hidden" name="do" value={what} />
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children(pending)}
      <Said s={s} />
    </form>
  );
}
const field = "grid gap-1 font-semibold";

export function OneTap({ what, hidden, label, on }: { what: string; hidden: Record<string, string>; label: string; on?: boolean }) {
  return <Form what={what} hidden={hidden}>{(p) => <button type="submit" disabled={p} aria-pressed={on} className={buttonClass(on ? "secondary" : "ghost", "sm", "rounded-full")}>{label}</button>}</Form>;
}

export function TierForm() {
  return (
    <Form what="tier" className="grid gap-2 rounded-[14px] border border-line p-3">
      {(p) => (<>
        <label className={field}>Level name<input name="name" required maxLength={CAP_WORD} placeholder="Barn Crew" className="input min-h-12" /></label>
        <label className={field}>What fans get<textarea name="perks" maxLength={CAP_LONG} rows={2} placeholder="Early clips, fans-only posts" className="input" /></label>
        <label className={field}>Price from Plans and Billing (leave empty for a free level)<input name="price_ref" maxLength={CAP_REF} className="input min-h-12" /></label>
        <button type="submit" disabled={p} className={buttonClass("primary", "md", "justify-self-start")}>Add level</button>
      </>)}
    </Form>
  );
}

export function SettingsForm({ gifts, club }: { gifts: boolean; club: boolean }) {
  return (
    <Form what="settings" className="grid gap-2">
      {(p) => (<>
        <label className="flex min-h-12 items-center gap-2"><input type="checkbox" name="gifts_on" defaultChecked={gifts} className="size-5 accent-teal" />Take gifts and tips on my posts and lives</label>
        <label className="flex min-h-12 items-center gap-2"><input type="checkbox" name="fan_club_on" defaultChecked={club} className="size-5 accent-teal" />Fan Club open to new fans</label>
        <button type="submit" disabled={p} className={buttonClass("secondary", "md", "justify-self-start")}>Save</button>
      </>)}
    </Form>
  );
}

export function LabelForm({ post }: { post: string }) {
  return (
    <Form what="label" hidden={{ post }}>
      {(p) => (<>
        <label className="grow"><span className="sr-only">Sponsor</span><input name="sponsor" required maxLength={CAP_NAME} placeholder="Paid partnership with…" className="input min-h-12 w-full" /></label>
        <button type="submit" disabled={p} className={buttonClass("secondary", "md")}>Add label</button>
      </>)}
    </Form>
  );
}

export function LinkForm({ post }: { post: string }) {
  return (
    <Form what="link" hidden={{ post }}>
      {(p) => (<>
        <label><span className="sr-only">Marketplace listing</span><input name="listing_ref" required maxLength={CAP_REF} placeholder="Marketplace listing" className="input min-h-12" /></label>
        <label><span className="sr-only">Label</span><input name="label" required maxLength={CAP_WORD} placeholder="Short label" className="input min-h-12" /></label>
        <button type="submit" disabled={p} className={buttonClass("secondary", "md")}>Add link</button>
      </>)}
    </Form>
  );
}

const AMOUNTS = GIFT_AMOUNTS.map((c) => [String(c / 100), money(c)] as const);

export function GiftForm({ post }: { post: string }) {
  return (
    <Form what="gift" gift hidden={{ post }} className="grid gap-3">
      {(p) => (<>
        <fieldset className="flex flex-wrap gap-3"><legend className="mb-1 font-semibold">Amount</legend>
          {[...AMOUNTS, ["other", "Other"] as const].map(([v, l], i) => (
            <label key={v} className="flex min-h-12 items-center gap-2 rounded-[12px] border border-line px-3">
              <input type="radio" name="amount" value={v} defaultChecked={i === 0} className="size-5 accent-teal" />{l}
            </label>
          ))}
        </fieldset>
        <label className={field}>Other amount<input name="other" inputMode="decimal" maxLength={CAP_MONEY} className="input min-h-12" /></label>
        <label className={field}>Note (optional)<input name="note" maxLength={CAP_LINE} className="input min-h-12" /></label>
        <button type="submit" disabled={p} className={buttonClass("primary", "md", "justify-self-start")}>Go to checkout</button>
      </>)}
    </Form>
  );
}
