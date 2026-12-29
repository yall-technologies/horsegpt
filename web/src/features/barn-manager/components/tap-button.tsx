"use client";
import { useState, useTransition } from "react";
import { Note } from "@/components/riding/dialog";
import { Button, type ButtonSize, type ButtonVariant, type IconName } from "@core/ui";
import { sendOrKeep } from "@features/barn-manager/offline/hooks/send-or-keep";
import { doThing } from "../actions/do-thing";
import { dropRow } from "../actions/drop-row";
import type { DoingKey, DropKey } from "../domain/doings";

export type TapLook = { label: string; /** Which row it is for. A screen reader hears it after the words on the button. */ about?: string; variant?: ButtonVariant; size?: ButtonSize; icon?: IconName; className?: string; ask?: string };
type Told = { ok: boolean; message: string };

/** One tap runs `go` and says what happened. With `ask`, it wants a second tap first. */
export function RunButton({ go, label, about, ask, size = "sm", ...look }: TapLook & { go: () => Promise<Told> }) {
  const [told, setTold] = useState<Told | null>(null);
  const [sure, setSure] = useState(!ask);
  const [busy, start] = useTransition();
  const asking = Boolean(ask) && sure;
  const tap = () => {
    if (!sure) { setSure(true); return; }
    start(async () => { setTold(await go().catch(() => ({ ok: false, message: "No signal. Nothing changed: try again." }))); setSure(!ask); });
  };
  return (
    <>
      <Button size={size} disabled={busy} aria-label={about && !asking ? `${label}: ${about}` : undefined} onClick={tap} {...look}>{asking ? ask : label}</Button>
      {told && <Note r={told} className="basis-full" />}
    </>
  );
}
export function TapButton({ act, args, ...look }: TapLook & { act: DoingKey; args: Record<string, string> }) {
  const go = () => doThing(act, args);
  // A chore can wait for signal. Everything else here needs an answer from somebody, so it is tried again instead.
  const chore = act.startsWith("chore");
  return <RunButton go={chore ? () => sendOrKeep({ kind: "chore", target: `chore:${args.event}:${args.occurs_at}`, label: look.about ?? look.label, anyDay: true, args: { act, ...args } }, go) : go} {...look} />;
}
export function DropRowButton({ kind, id, ...look }: TapLook & { kind: DropKey; id: string }) {
  return <RunButton go={() => dropRow(kind, id)} {...look} />;
}
