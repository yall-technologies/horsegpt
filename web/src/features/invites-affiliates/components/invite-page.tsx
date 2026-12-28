import { ButtonLink, PageHeader } from "@core/ui";
import { loadInvitePage } from "../services/load-invite-page";
import { loadProgram } from "../services/load-program";
import { loadTeamPages } from "../services/load-team-pages";
import { InviteChain } from "./invite-chain";
import { InviteCounts } from "./invite-counts";
import { InviteList } from "./invite-list";
import { InviteMaker } from "./invite-maker";
import { JoinLinkCard } from "./join-link-card";
import { SharePosts } from "./share-posts";

/** The "Invite someone" screen (route: /invite). */
export async function InvitePage() {
  const [p, program, pages] = await Promise.all([loadInvitePage(), loadProgram(), loadTeamPages()]);
  return (
    <div className="mx-auto grid max-w-[880px] gap-8">
      <PageHeader title="Invite someone" sub={`HorseGPT is invite-only. Each link is for one ${p.phoneOn ? "cell number or email" : "email"} and works once. Riders under 18 can join too.`} />
      <InviteMaker phoneOn={p.phoneOn} pages={pages} />
      {p.joinLink ? <><JoinLinkCard {...p.joinLink} /><SharePosts posts={program?.posts ?? []} url={p.joinLink.url} disclosure={program?.disclosure ?? null} /></> : null}
      <div className="grid gap-3"><InviteCounts counts={p.counts} /><ButtonLink href="/invite/earnings" icon="wallet" className="justify-self-start">Your invite earnings</ButtonLink></div>
      <InviteList invites={p.invites} failed={p.invitesFailed} phoneOn={p.phoneOn} />
      <InviteChain chain={p.chain} failed={p.chainFailed} isAdmin={p.isAdmin} />
    </div>
  );
}
