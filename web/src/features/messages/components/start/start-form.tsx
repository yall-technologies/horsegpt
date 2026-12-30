"use client";
import { useActionState } from "react";
import { Button, Icon } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { startChat } from "../../actions/start-chat";
import { ICON } from "../../config/ui";
import { Said } from "../parts/said";

export function StartForm({ to, name, max }: { to: string; name: string; max: number }) {
  const [r, run, busy] = useActionState(startChat, {});
  return (
    <form action={run} onSubmit={keepTyped(run)} className="grid gap-3">
      <input type="hidden" name="to" value={to} />
      <Said r={r} />
      <textarea name="body" aria-label={`Message to ${name}`} placeholder="Say hello" required maxLength={max} rows={4} className="input text-[16.5px]" />
      <Button type="submit" variant="primary" disabled={busy} className="justify-self-start"><Icon name="send" size={ICON.normal} />{busy ? "Sending…" : "Send"}</Button>
    </form>
  );
}
