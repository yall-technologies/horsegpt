"use client";
import Link from "next/link";
import { useActionState } from "react";
import { acceptAction } from "@/app/(app)/barn/team/actions";
import { Note } from "@/components/riding/dialog";
import { Badge, Button, ButtonLink, Card } from "@/components/ui";

const WHY: Record<string, string> = {
  used: "This invite was already used.",
  expired: "This invite ended. Invites last 7 days.",
  revoked: "This invite was turned off.",
  unknown: "This invite isn't for the email you are signed in with, or the link isn't right.",
};

// The whole invite card is one client piece, so the "you're on the team" note stays after the page refreshes
// (the invite then reads as "used").
export function JoinCard({ code, status, inviter, target, role, kind = "barn", sees = null }: { code: string; status: string; inviter: string | null; target: string | null; role: string; kind?: "barn" | "horse"; sees?: string | null }) {
  const [r, action, pending] = useActionState(acceptAction, null);
  const horse = kind === "horse";
  if (r?.ok) {
    return (
      <Card className="grid max-w-xl gap-3">
        <Note r={horse ? { ok: true, message: `${target ?? "The horse"} is shared with you.` } : r} />
        {horse ? <p><Link href="/vet">Open the horses shared with you</Link>.</p>
          : <p><Link href="/barn/team">Open the barn team</Link> or <Link href="/calendar">see the shared calendar</Link>.</p>}
      </Card>
    );
  }
  if (status !== "ok") {
    return (
      <Card className="grid gap-3">
        <p className="font-semibold">{WHY[status] ?? WHY.unknown}</p>
        <p className="text-muted">Sign in with the email the invite was sent to, or ask for a new link.</p>
        <ButtonLink href="/barn/team" className="justify-self-start">Back to the barn team</ButtonLink>
      </Card>
    );
  }
  return (
    <Card className="grid max-w-xl gap-4">
      <h2>{horse ? `${inviter ?? "Someone"} shared ${target ?? "a horse"} with you` : `${inviter ?? "Someone"} invited you to ${target ?? "a barn"}`}</h2>
      <p className="flex flex-wrap items-center gap-2">Your role: <Badge tone="teal">{role}</Badge></p>
      {sees && <p data-testid="join-sees">{sees}</p>}
      {horse ? <p className="text-muted">The owner can change or stop this at any time.</p>
        : <p className="text-muted">You will see the shared barn calendar and the horses this role is allowed to see. The owner or a manager can change this later, and you can leave any time from the <Link href="/barn/team">barn team page</Link>.</p>}
      <form action={action} className="grid gap-3">
        <input type="hidden" name="code" value={code} />
        <Button type="submit" variant="primary" icon="check" disabled={pending} className="justify-self-start max-md:w-full max-md:justify-self-stretch">{pending ? "Joining..." : horse ? "Accept" : "Join the team"}</Button>
        <Note r={r} />
      </form>
    </Card>
  );
}
