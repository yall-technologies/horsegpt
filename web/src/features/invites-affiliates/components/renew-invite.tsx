"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { renewInvite } from "../actions/renew-invite";
import type { InviteState } from "../domain/types";
import { InviteReady } from "./invite-ready";

/** For an invite that ran out or was turned off: a new link for the same person, ready to send. Once renewed, only the fresh link stays on screen. */
export function RenewInvite({ id, renewed }: { id: string; renewed: boolean }) {
  const [s, run, pending] = useActionState<InviteState, FormData>(renewInvite, {});
  if (s.link) return <InviteReady s={s} />;
  if (renewed) return null;
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" disabled={pending}>{pending ? "Making link…" : "Make a new link"}</Button>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
    </form>
  );
}
