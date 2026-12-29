"use client";
import { useTransition, type ReactNode } from "react";
import { Button, type ButtonVariant } from "@core/ui/button";
import type { IconName } from "@core/ui/icons";
import { clearMissedAction } from "../actions/clear-missed";
import { doneAction } from "../actions/mark-item-done";
import { moveItemAction } from "../actions/move-item";
import { skipAction } from "../actions/skip-item";
import { LOST, type DoneResult } from "../domain/action-result";
import { say } from "./undo-bar";

type Target = { id: string; at: string; title: string };

/** One tap on one date. The answer shows in the page's UndoBar, because the row may be gone by then. */
function TapButton({ t, act, extra, icon, variant = "ghost", className, children, busy, size = "sm" }: {
  t: Target; act: (f: FormData) => Promise<DoneResult>; extra?: Record<string, string>; icon?: IconName; variant?: ButtonVariant; className?: string; children: ReactNode; busy: string; size?: "sm" | "md";
}) {
  const [pending, go] = useTransition();
  const tap = () => go(async () => {
    const f = new FormData();
    for (const [k, v] of Object.entries({ id: t.id, at: t.at, ...extra })) f.set(k, v);
    const r: DoneResult = await act(f).catch(() => LOST);
    say({ ...r, message: r.ok ? `${t.title}: ${r.message}` : r.message });
  });
  return (
    <Button size={size} variant={variant} icon={icon} className={className} disabled={pending} onClick={tap}>
      {pending ? busy : children}<span className="sr-only">: {t.title}</span>
    </Button>
  );
}

export const DoneButton = (t: Target & { className?: string }) => <TapButton t={t} act={doneAction} icon="check" variant="secondary" className={t.className} busy="Saving...">Done</TapButton>;
export const SkipButton = ({ size, ...t }: Target & { size?: "sm" | "md" }) => <TapButton t={t} act={skipAction} size={size} variant={size ? "secondary" : "ghost"} busy="Skipping...">Skip</TapButton>;
export const MoveButton = ({ to, label, ...t }: Target & { to: string; label: string }) => <TapButton t={t} act={moveItemAction} extra={{ to }} busy="Moving...">{label}</TapButton>;
export const ClearMissedButton = (t: Target & { className?: string }) => <TapButton t={t} act={clearMissedAction} icon="check" variant="secondary" className={t.className} busy="Clearing...">Clear missed</TapButton>;
