import { PageHeader } from "@core/ui";
import { GuideLink } from "@features/admin-support/server";
import { loadInvitePage } from "../services/load-invite-page";
import { InviteChain } from "./invite-chain";
import { InviteCounts } from "./invite-counts";
import { InviteList } from "./invite-list";
import { InviteMaker } from "./invite-maker";
import { JoinLinkCard } from "./join-link-card";

/** The "Invite someone" screen (route: /invite). */
export async function InvitePage() {
  const p = await loadInvitePage();
  return (
    <div className="mx-auto grid max-w-[880px] gap-8">
      <PageHeader title="Invite someone" sub={`HorseGPT is invite-only. Each link is for one ${p.phoneOn ? "cell number or email" : "email"} and works once. Riders under 18 can join too.`} />
      <GuideLink screen="/invite" />
      <InviteMaker phoneOn={p.phoneOn} />
      {p.joinLink ? <JoinLinkCard {...p.joinLink} /> : null}
      <InviteCounts counts={p.counts} />
      <InviteList invites={p.invites} failed={p.invitesFailed} phoneOn={p.phoneOn} />
      <InviteChain chain={p.chain} failed={p.chainFailed} isAdmin={p.isAdmin} />
    </div>
  );
}
