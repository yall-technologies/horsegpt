import type { Metadata } from "next";
import { JoinCard } from "@/components/barn/accept-invite";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ButtonLink, Card, ErrorState, PageHeader } from "@/components/ui";
import { healthWords, isInviteCode, roleLabel } from "@/lib/barn-team";
import { peekInvite } from "@/lib/data/barn-team";

export const metadata: Metadata = { title: "Join a barn team" };

// Where an invite link lands: /barn/join/[code]. The database only answers for the invited email.
export default async function JoinBarnPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const bad = (
    <Card className="grid gap-3">
      <p>This invite link isn&apos;t right. Ask the barn owner or manager for a new one.</p>
      <ButtonLink href="/barn/team" className="justify-self-start">Back to the barn team</ButtonLink>
    </Card>
  );
  if (!isInviteCode(code)) return (<><PageHeader title="Join a barn team" />{bad}</>);
  const { state, peek } = await peekInvite(code);
  const horse = peek?.target === "horse";
  const sees = peek && peek.status === "ok" && peek.can_see_health != null
    ? `What you will see: ${healthWords(Boolean(peek.can_see_health), peek.health_areas)}. ${peek.can_edit ? "You can add records." : "View only."}${peek.can_see_money ? " Money too." : " No money."}`
    : null;
  return (
    <>
      <PageHeader title={horse ? "A horse was shared with you" : "Join a barn team"} />
      {state === "missing" ? <NotSwitchedOn what="Barn invites" />
        : state === "error" ? <ErrorState title="The invite didn't load." body="It may be a weak signal. Reload the page to try again." />
        : <JoinCard code={code} status={peek?.status ?? "unknown"} inviter={peek?.inviter_name ?? null} target={peek?.target_name ?? null} role={roleLabel(peek?.role ?? "")} kind={horse ? "horse" : "barn"} sees={sees} />}
    </>
  );
}
