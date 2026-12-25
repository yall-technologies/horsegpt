import Link from "next/link";
import { cancelInvite, makePrimary, removeLine, setAccess } from "@/lib/data/people";
import { ACCESS_HELP, accessFor, pct, roleName, shortDate, statusTag, type Line, type PageState } from "@/lib/people";
import { Badge, Button, ButtonLink, Card, EmptyState } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { PartyMark } from "./party-mark";
import { FrozenBanner } from "./people-lists";
import { SectionLabel } from "./sub-page";
import { getSwitches } from "@core/switches/get-switches";
import { SendInvite } from "@features/invites-affiliates";

const SOURCE: Record<string, string> = {
  invite: "Invited", claim: "Claimed with proof", upload: "From uploaded papers", sale: "Bought", share_sale: "Bought a share", lease: "Lease",
  estate: "From an estate", business_close: "From a business that closed", recovery: "Staff recovery", staff: "Set by HorseGPT staff", setup: "Added at setup",
};

// One person or business on a page: what they can do, Primary contact, and removing them (R4, R7, R9).
export async function LineManage({ line: l, state, here, back, what, to, sharesHref, endsSale }: { line: Line | undefined; state: PageState; here: string; back: string; what: string; to?: string; sharesHref?: string; endsSale?: boolean }) {
  if (!l) {
    return (
      <EmptyState icon="profiles" title="This person isn't on the list anymore"
        body="They may have been removed, or their invite ran out. The history keeps every change.">
        <ButtonLink href={back} variant="secondary">Back to the People list</ButtonLink>
      </EmptyState>
    );
  }
  const { phoneSignIn: phoneOn } = await getSwitches();
  const owner = state.my_access === "Full owner";
  const holdsShare = l.role === "owner" && l.on_horsegpt && ((l.share_pct ?? 0) > 0 || l.joint_no_split);
  const tag = statusTag(l);
  const levels = accessFor(l.role);
  const removeWord = l.is_me ? `Leave ${what}` : `Remove ${l.name}`;
  return (
    <div className="grid gap-5">
      {state.frozen && <FrozenBanner />}
      <Card className="flex items-center gap-3">
        <PartyMark name={l.name} kind={l.party_kind} size={48} />
        <div className="grid min-w-0 flex-1 gap-0.5">
          <p className="text-[18px] font-bold long-text">{l.name}{l.is_me && <span className="font-normal text-muted"> (you)</span>}</p>
          <p className="text-muted tabular-nums">
            {roleName(l.role)}{l.role === "owner" && (l.joint_no_split ? " · Joint, no split" : l.share_pct != null ? ` · ${pct(l.share_pct)}` : "")}
            {l.is_primary ? " · Primary contact" : ""}{l.detail ? ` · ${l.detail}` : ""}
          </p>
          {l.slug && <Link href={`/profiles/${l.slug}/people`} className="text-[15px]">See who acts for {l.name}</Link>}
        </div>
        <Badge tone={tag.tone === "ok" ? "teal" : tag.tone === "warn" ? "warn" : "neutral"}>{tag.text}</Badge>
      </Card>

      {!l.on_horsegpt && !state.frozen && (owner || state.my_access === "Can edit") && (
        <SendInvite who={l.name} what={what} startEmail={to && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to) ? to : ""} phoneOn={phoneOn} />
      )}

      {l.status === "invited" && (
        <div className="notice grid gap-2">
          <p>Invite sent. {l.invite_expires_at ? `It runs out on ${shortDate(l.invite_expires_at)} if nobody answers.` : "It runs out after 30 days if nobody answers."}</p>
          {owner && !state.frozen && (
            <form action={cancelInvite}>
              <input type="hidden" name="line" value={l.id} /><input type="hidden" name="back" value={back} />
              <Button type="submit" variant="secondary">Cancel the invite</Button>
            </form>
          )}
        </div>
      )}

      {owner && !state.frozen && l.status === "active" && (
        <section aria-labelledby="access-h" className="grid gap-2">
          <SectionLabel id="access-h">What can they do here?</SectionLabel>
          <form action={setAccess} className="grid gap-3">
            <input type="hidden" name="line" value={l.id} /><input type="hidden" name="back" value={here} />
            <fieldset className="grid gap-2">
              <legend className="sr-only">Access for {l.name}</legend>
              {levels.map((a) => (
                <label key={a} className="flex min-h-14 cursor-pointer items-start gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-3.5 py-3 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
                  <input type="radio" name="access" value={a} defaultChecked={a === l.access} className="mt-0.5 h-5 w-5 accent-teal" />
                  <span className="grid"><span className="font-semibold">{a}</span><span className="text-[14.5px] text-muted">{ACCESS_HELP[a]}</span></span>
                </label>
              ))}
            </fieldset>
            {l.role !== "owner" && <p className="text-[14.5px] text-muted">A {roleName(l.role).toLowerCase()} can go up to {levels[levels.length - 1]}. Full owner is only for owners.</p>}
            <Button type="submit" variant="primary" className="w-full sm:w-auto sm:justify-self-start">Save access</Button>
          </form>
        </section>
      )}

      {!owner && l.status === "active" && (
        <p><span className="font-semibold">{l.access}:</span> <span className="text-muted">{ACCESS_HELP[l.access]}</span></p>
      )}

      {owner && !state.frozen && l.role === "owner" && l.status === "active" && !l.is_primary && (
        <section aria-labelledby="primary-h" className="grid gap-2">
          <SectionLabel id="primary-h">Primary contact</SectionLabel>
          <p className="text-[15px]">The Primary contact gets official notices for {what}. There is always exactly one. It moves when {l.name} says yes.</p>
          <form action={makePrimary}>
            <input type="hidden" name="line" value={l.id} /><input type="hidden" name="back" value={here} />
            <Button type="submit" variant="secondary">Ask {l.name} to be Primary contact</Button>
          </form>
        </section>
      )}

      <section aria-labelledby="facts-h" className="grid gap-2">
        <SectionLabel id="facts-h">Details</SectionLabel>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-[16px] border border-line p-4 text-[15.5px]">
          <dt className="text-muted">Starts</dt><dd className="tabular-nums">{shortDate(l.starts_on) || "Not set"}</dd>
          <dt className="text-muted">Ends</dt><dd className="tabular-nums">{shortDate(l.ends_on) || "No end date"}</dd>
          <dt className="text-muted">How they were added</dt><dd>{SOURCE[l.source ?? ""] ?? "Invited"}</dd>
          <dt className="text-muted">Proof</dt><dd>{tag.text}</dd>
        </dl>
      </section>

      {(owner || l.is_me) && !state.frozen && l.status === "active" && (
        <section aria-labelledby="remove-h" className="grid gap-2">
          <SectionLabel id="remove-h">{l.is_me ? `Leave ${what}` : `Remove from ${what}`}</SectionLabel>
          {l.is_primary ? (
            <p className="notice">{l.is_me ? "You are" : `${l.name} is`} the Primary contact. Pick a new Primary contact first, then {l.is_me ? "you can leave" : "they can be removed"}.</p>
          ) : holdsShare && sharesHref && !l.is_me ? (
            <p>{l.name} owns part of {what}, so they have to say yes before their share goes. <Link href={sharesHref}>Change the owner shares</Link> and set theirs to 0.</p>
          ) : (
            <form action={removeLine} className="grid gap-3">
              <input type="hidden" name="line" value={l.id} /><input type="hidden" name="back" value={back} />
              {l.is_me && endsSale && (
                <p className="notice">A sale of {what} is waiting only for your answer. If you leave, the sale goes through. To stop it, say no in <Link href="/needs-you">Needs you</Link> first.</p>
              )}
              <p className="text-[15px]">
                Their name stays on the history and on what they added.
              </p>
              <div className="field">
                <label htmlFor="reason">Reason <span className="font-normal text-muted">optional, only owners see it</span></label>
                <input id="reason" name="reason" maxLength={300} className="input min-h-14 md:min-h-12" />
              </div>
              <ConfirmButton className="btn btn-danger min-h-14 md:min-h-12 sm:justify-self-start" label={removeWord} confirmLabel={`Tap again to ${removeWord.charAt(0).toLowerCase()}${removeWord.slice(1)}`} />
            </form>
          )}
        </section>
      )}
    </div>
  );
}
