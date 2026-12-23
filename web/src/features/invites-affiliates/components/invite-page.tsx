import { PageHeader } from "@core/ui";
import { loadInvitePage } from "../services/load-invite-page";
import { InviteChain } from "./invite-chain";
import { InviteCounts } from "./invite-counts";
import { InviteList } from "./invite-list";
import { InviteMaker } from "./invite-maker";

/** The "Invite someone" screen (route: /invite). */
export async function InvitePage({ nested = false }: { nested?: boolean }) {
  const p = await loadInvitePage();
  return (
    <div className="mx-auto grid max-w-[880px] gap-8">
      {nested ? <h2 className="text-[20px]">Invite one person</h2> : <PageHeader title="Invite someone" sub={`Each link is for one ${p.phoneOn ? "cell number or email" : "email"} and works once.`} />}
      <InviteMaker phoneOn={p.phoneOn} />
      <InviteCounts counts={p.counts} />
      <InviteList invites={p.invites} failed={p.invitesFailed} phoneOn={p.phoneOn} />
      <InviteChain chain={p.chain} failed={p.chainFailed} isAdmin={p.isAdmin} />
    </div>
  );
}
