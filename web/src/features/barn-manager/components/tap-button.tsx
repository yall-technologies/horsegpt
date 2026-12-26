"use client";
import { useState, useTransition } from "react";
import { Note } from "@/components/riding/dialog";
import { Button, type ButtonSize, type ButtonVariant, type IconName } from "@core/ui";
import { doThing } from "../actions/do-thing";
import { dropRow } from "../actions/drop-row";
import type { DoingKey, DropKey } from "../domain/doings";

export type TapLook = { label: string; aria?: string; variant?: ButtonVariant; size?: ButtonSize; icon?: IconName; className?: string; ask?: string };
type Told = { ok: boolean; message: string };

/** One tap runs `go` and says what happened. With `ask`, it wants a second tap first. */
export function RunButton({ go, label, aria, ask, size = "sm", ...look }: TapLook & { go: () => Promise<Told> }) {
  const [told, setTold] = useState<Told | null>(null);
  const [sure, setSure] = useState(!ask);
  const [busy, start] = useTransition();
  const tap = () => {
    if (!sure) { setSure(true); return; }
    start(async () => { setTold(await go().catch(() => ({ ok: false, message: "No signal. Nothing changed: try again." }))); setSure(!ask); });
  };
  return (
    <>
      <Button size={size} disabled={busy} aria-label={sure ? aria : undefined} onClick={tap} {...look}>{ask && sure ? ask : label}</Button>
      {told && <Note r={told} className="basis-full" />}
    </>
  );
}
export function TapButton({ act, args, ...look }: TapLook & { act: DoingKey; args: Record<string, string> }) {
  return <RunButton go={() => doThing(act, args)} {...look} />;
}
export function DropRowButton({ kind, id, ...look }: TapLook & { kind: DropKey; id: string }) {
  return <RunButton go={() => dropRow(kind, id)} {...look} />;
}
