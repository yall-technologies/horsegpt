import { Badge, Button, EmptyState } from "@core/ui";
import { formatPhone, isE164 } from "@features/accounts-signin";
import { setInviteNote } from "../actions/set-invite-note";
import { revokeInvite } from "../actions/revoke-invite";
import { INVITE_LABEL_MAX } from "../config/invites";
import { inviteStatus, shortDate } from "../domain/invite-status";
import type { InviteRow } from "../domain/types";
import { RenewInvite } from "./renew-invite";

function InviteItem({ i }: { i: InviteRow }) {
  const st = inviteStatus(i.replaced ? "replaced" : i.status);
  return (
    <li className="grid gap-2 rounded-[14px] border border-line bg-card p-3.5 sm:flex sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h3 className="long-text text-[16.5px]">{i.email && isE164(i.email) ? formatPhone(i.email) : i.email ?? "Invite with no name on it"}</h3>
        {i.label && <p className="text-[15px] text-muted long-text">{i.label}</p>}
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14.5px] text-muted tabular-nums">
          <Badge tone={st.tone}>{st.label}</Badge>
          <span>Made {shortDate(i.created_at)}</span>
          {i.sent_at && <span>Sent {shortDate(i.sent_at)} by {i.channel}</span>}
          {i.opened_at && <span>Opened {shortDate(i.opened_at)}</span>}
          {i.used_at && <span>Joined {shortDate(i.used_at)}</span>}
        </p>
        <details className="mt-1 text-[15px]">
          <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold">{i.label ? "Change your note" : "Add a note"}</summary>
          <form action={setInviteNote} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="id" value={i.id} />
            <input name="label" aria-label="Your note" defaultValue={i.label ?? ""} maxLength={INVITE_LABEL_MAX} className="input min-w-0 flex-1" />
            <Button type="submit" size="sm">Save note</Button>
          </form>
        </details>
      </div>
      {i.status === "ok" && (
        <form action={revokeInvite}><input type="hidden" name="id" value={i.id} />
          <button className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-error bg-card px-4 font-semibold text-error hover:bg-error-soft">Turn off</button>
        </form>
      )}
      {(i.status === "expired" || i.status === "revoked") && <RenewInvite id={i.id} renewed={Boolean(i.replaced)} />}
    </li>
  );
}

export function InviteList({ invites, failed, phoneOn }: { invites: InviteRow[]; failed: boolean; phoneOn: boolean }) {
  return (
    <section aria-labelledby="list" className="grid gap-3">
      <h2 id="list">Your invite links</h2>
      {failed ? <p role="alert" className="error-box">Your invites didn&rsquo;t load. Check your signal and reload the page.</p> :
        invites.length === 0 ? <EmptyState icon="invite" title="No invites yet" body={`Make your first invite link above. Each one works once, for the ${phoneOn ? "number or email" : "email"} you type.`} /> : (
        <ul className="grid gap-2">{invites.map((i) => <InviteItem key={i.id} i={i} />)}</ul>
      )}
    </section>
  );
}
