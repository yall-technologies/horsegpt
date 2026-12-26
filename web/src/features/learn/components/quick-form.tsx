"use client";
import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button, buttonClass, cx, type ButtonSize, type ButtonVariant } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import type { Told } from "../domain/form";

type Action = (prev: Told, form: FormData) => Promise<Told>;

/**
 * Any form in Learn: hidden values, boxes, one button, and the answer in words underneath. A problem keeps what was typed; a save empties the boxes
 * unless `keep` is on, and goes to the next page when the action names one. `confirm` asks for a second tap.
 */
export function QuickForm({ action, hidden = {}, label, busyLabel = "Saving…", confirm, variant = "primary", size = "md", keep = false, className, buttonClassName, children, onDone }: {
  action: Action; hidden?: Record<string, string>; label: string; busyLabel?: string; confirm?: string; variant?: ButtonVariant; size?: ButtonSize; keep?: boolean;
  className?: string; buttonClassName?: string; children?: ReactNode; onDone?: () => void;
}) {
  const router = useRouter();
  const [round, setRound] = useState(0);
  const [state, act, busy] = useActionState<Told, FormData>(async (prev, form) => {
    const r = await action(prev, form);
    if (r.ok) {
      if (!keep) setRound((n) => n + 1);
      onDone?.();
      if (r.go) router.push(r.go); else router.refresh();
    }
    return r;
  }, {});
  // React empties a form after every action; posting by hand keeps the words when something is wrong.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => act(form));
  };
  return (
    <form action={act} onSubmit={onSubmit} aria-busy={busy} className={cx("grid gap-3", className)}>
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children && <div key={round} className="grid gap-3">{children}</div>}
      {confirm
        ? <ConfirmButton label={busy ? busyLabel : label} confirmLabel={confirm} className={buttonClass(variant, size, cx("justify-self-start", buttonClassName))} />
        : <Button type="submit" variant={variant} size={size} disabled={busy} className={cx("w-full sm:w-auto sm:justify-self-start", buttonClassName)}>{busy ? busyLabel : label}</Button>}
      {state.error ? <p role="alert" className="error-box">{state.error}</p> : <p role="status" className={state.ok ? "text-[15px] font-semibold text-ok" : "sr-only"}>{state.ok ?? ""}</p>}
    </form>
  );
}
