import "server-only";
import { Button, ConfirmButton } from "@core/ui";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { sendSpecialPrice } from "../actions/mine-special";
import { setAdGroups } from "../actions/mine-groups";
import { savePrivate } from "../actions/mine-private";
import { markSold } from "../actions/mine-sold";
import { touchAd } from "../actions/mine-touch";
import { TEXT } from "../domain/form";
import { AdActForm } from "./ad-act-form";
import { AdHeldNote } from "./ad-held-note";

export type MineNumbers = { listing_id: string; saves: number; questions: number; offers: number; best_cents: number | null; waiting: number; can_top: boolean; still: boolean; parent_ok: string | null; held: boolean; taken: boolean };
export type MinePrivate = { listing_id: string; min_offer_cents: number | null; auto_reply: string | null; note: string | null };
type Ad = { id: string; title: string; status: string; price_cents: number | null };

const CENTS = 100;
const dollars = (c: number | null | undefined) => (c === null || c === undefined ? "" : String(Number(c) / CENTS));
const summary = "flex min-h-11 cursor-pointer items-center text-[15px] font-semibold";
const money = (c: number) => `$${(Number(c) / CENTS).toLocaleString("en-US")}`;

/** The seller's numbers and tools for one ad. `groups` is null when group boards are switched off. */
export function MineAdTools({ ad, numbers, secret, groups, onGroups }: {
  ad: Ad; numbers: MineNumbers | undefined; secret: MinePrivate | undefined; groups: { id: string; name: string }[] | null; onGroups: ReadonlySet<string>;
}) {
  const live = ad.status === "active";
  const counts: [string, string | number][] = numbers ? [["Saves", numbers.saves], ["Public questions", numbers.questions], ["To answer", numbers.waiting], ["Offers", numbers.offers],
    ...(numbers.best_cents === null ? [] : [["Best open offer", money(numbers.best_cents)] as [string, string]])] : [];
  return (
    <div className="grid gap-2">
      {numbers && <AdHeldNote parentOk={numbers.parent_ok} held={numbers.held} taken={numbers.taken} />}
      {counts.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[15px] sm:grid-cols-3">
          {counts.map(([k, v]) => <div key={k} className="flex justify-between gap-2 border-b border-line py-1"><dt className="text-muted">{k}</dt><dd className="font-semibold num">{v}</dd></div>)}
        </dl>
      )}
      {live && (
        <AdActForm action={touchAd} className="grid gap-2">
          <input type="hidden" name="listing" value={ad.id} />
          {numbers?.still && <p className="font-semibold">Is this still for sale? Say so, or it may come down.</p>}
          <div className="flex flex-wrap gap-2">
            {numbers?.can_top && <Button type="submit" name="what" value="top" variant="secondary">Move to the top</Button>}
            <Button type="submit" name="what" value="still" variant="ghost">Still for sale</Button>
          </div>
        </AdActForm>
      )}
      {live && (
        <details>
          <summary className={summary}>Mark it sold with the price</summary>
          <AdActForm action={markSold}>
            <input type="hidden" name="listing" value={ad.id} />
            <Field label="Sold price in dollars (optional)" htmlFor={`sold-${ad.id}`} hint="The ad then shows this as its price."><TextInput id={`sold-${ad.id}`} name="price" inputMode="decimal" autoComplete="off" aria-describedby={`sold-${ad.id}-hint`} /></Field>
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="hide" className="h-5 w-5" />Hide the sold price from price help</label>
            <ConfirmButton className="btn btn-secondary justify-self-start" label="Mark it sold" confirmLabel="Yes, it sold" />
          </AdActForm>
        </details>
      )}
      {live && ad.price_cents !== null && (
        <details>
          <summary className={summary}>Special price for people who saved it</summary>
          <AdActForm action={sendSpecialPrice}>
            <input type="hidden" name="listing" value={ad.id} />
            <Field label="Special price in dollars" htmlFor={`sp-${ad.id}`}><TextInput id={`sp-${ad.id}`} name="price" inputMode="decimal" autoComplete="off" required /></Field>
            <Button type="submit" variant="secondary" className="justify-self-start">Send the special price</Button>
          </AdActForm>
        </details>
      )}
      {live && groups && groups.length > 0 && (
        <details>
          <summary className={summary}>Group sale boards</summary>
          <AdActForm action={setAdGroups}>
            <input type="hidden" name="listing" value={ad.id} />
            <fieldset className="grid gap-1">
              <legend className="font-semibold">Show this ad on these boards</legend>
              {groups.map((g) => (
                <label key={g.id} className="flex min-h-11 items-center gap-2"><input type="checkbox" name="group" value={g.id} defaultChecked={onGroups.has(g.id)} className="h-5 w-5" /><span data-no-translate>{g.name}</span></label>
              ))}
            </fieldset>
            <Button type="submit" variant="secondary" className="justify-self-start">Save the boards</Button>
          </AdActForm>
        </details>
      )}
      <details>
        <summary className={summary}>Private settings</summary>
        <AdActForm action={savePrivate}>
          <input type="hidden" name="listing" value={ad.id} />
          <Field label="Lowest offer in dollars (optional)" htmlFor={`low-${ad.id}`} hint="Lower offers are turned down for you. Buyers never see this number."><TextInput id={`low-${ad.id}`} name="lowest" inputMode="decimal" defaultValue={dollars(secret?.min_offer_cents)} aria-describedby={`low-${ad.id}-hint`} /></Field>
          <Field label="First reply to buyers (optional)" htmlFor={`reply-${ad.id}`} hint="A buyer sees this on the ad after writing to you."><TextArea id={`reply-${ad.id}`} name="reply" rows={2} maxLength={TEXT.long} defaultValue={secret?.auto_reply ?? ""} aria-describedby={`reply-${ad.id}-hint`} /></Field>
          <Field label="Note to yourself (optional)" htmlFor={`note-${ad.id}`}><TextArea id={`note-${ad.id}`} name="note" rows={2} maxLength={TEXT.body} defaultValue={secret?.note ?? ""} /></Field>
          <Button type="submit" variant="secondary" className="justify-self-start">Save private settings</Button>
        </AdActForm>
      </details>
    </div>
  );
}
