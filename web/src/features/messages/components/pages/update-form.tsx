"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { sendPageUpdate } from "../../actions/send-page-update";
import { Said } from "../parts/said";

export function UpdateForm({ page, followers, max, perDay }: { page: string; followers: number; max: number; perDay: number }) {
  const [r, run, busy] = useActionState(sendPageUpdate, {});
  return (
    <form onSubmit={keepTyped(run)} className="grid gap-3">
      <input type="hidden" name="page" value={page} />
      <div className="field"><label htmlFor="u-b">Your news</label><textarea id="u-b" name="body" required maxLength={max} rows={3} className="input" /><p className="hint">Shows under Updates for {followers} {followers === 1 ? "follower" : "followers"}. Up to {perDay} a day.</p></div>
      <Said r={r} /><Button type="submit" variant="primary" disabled={busy || followers === 0} className="justify-self-start">Send to followers</Button>
    </form>
  );
}
