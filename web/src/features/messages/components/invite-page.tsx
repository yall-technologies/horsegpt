import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { isInviteToken } from "../domain/invite-token";
import { inviteOpen } from "../services/invite-open";
import { inviteJoinAction } from "../actions/invite-join-action";

export const inviteMetadata: Metadata = { title: "Group chat invite" };
type Search = Promise<{ state?: string }>;

const RULE: Record<string, string> = { open: "Anyone can join.", ask: "The group's admins say yes to each person.", invite: "This link counts as your invite." };

// /messages/join/[token] (BarnLine M22): a group chat invite link. Shows the group and joins by the Group's own rule.
export async function InvitePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Search }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const back = <Link href="/messages" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Messages</Link>;
  const v = isInviteToken(token) ? await inviteOpen(token) : null;
  if (!v) return <div className="mx-auto grid max-w-[560px] gap-3">{back}<EmptyState icon="link" title="This link doesn't work" body="It may have been replaced. Ask for a new one." /></div>;
  return (
    <div className="mx-auto grid max-w-[560px] gap-4">
      {back}
      <section className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
        <h1 className="text-[24px]">{v.name}</h1>
        <p className="text-[14.5px] text-muted"><span className="num">{v.members}</span> {v.members === 1 ? "member" : "members"} · {RULE[v.joinRule] ?? ""}</p>
        {sp.state === "requested" && <p role="status">Your request is waiting for the group&rsquo;s admins.</p>}
        {sp.state === "refused" && <p role="alert">You couldn&rsquo;t join this group.</p>}
        {v.inIt ? <Link href={`/messages/${v.threadId}`} className="btn btn-primary min-h-12 justify-self-start">Open the chat</Link> : (
          <form action={inviteJoinAction}><input type="hidden" name="token" value={token} />
            <button type="submit" className="btn btn-primary min-h-12">{v.joinRule === "ask" ? "Ask to join" : "Join"}</button></form>
        )}
      </section>
    </div>
  );
}
