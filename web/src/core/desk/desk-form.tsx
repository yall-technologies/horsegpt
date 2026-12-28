"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { Button, type ButtonVariant } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { orLost } from "./lost";
import { wrong, type DeskAction } from "./result";
import { TRY_AGAIN } from "./words";

type Props = { action: DeskAction; submit: ReactNode; variant?: ButtonVariant; small?: boolean; hidden?: Record<string, string | undefined>; children?: ReactNode; className?: string; keep?: boolean; go?: boolean; onSaved?: () => void };

/** A form that stays on screen. What was typed is kept when something is wrong and cleared once it's saved, unless keep is set. */
export function DeskForm({ action, submit, variant = "primary", small, hidden, children, className, keep, go, onSaved }: Props) {
  const [said, run, busy] = useActionState(orLost(action, wrong(TRY_AGAIN)), null), form = useRef<HTMLFormElement>(null), router = useRouter(), saved = useRef(onSaved);
  useEffect(() => { saved.current = onSaved; });
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => run(data));
  };
  useEffect(() => {
    if (!said?.ok) return;
    saved.current?.();
    if (go && said.href) router.push(said.href);
    else if (!keep) form.current?.reset();
  }, [said, keep, go, router]);
  return (
    <form ref={form} action={run} onSubmit={onSubmit} aria-busy={busy} className={cx("grid gap-3", className)}>
      {hidden && Object.entries(hidden).map(([k, v]) => (v === undefined ? null : <input key={k} type="hidden" name={k} value={v} />))}
      {children}
      <Button type="submit" variant={variant} size={small ? "sm" : "md"} disabled={busy} className="justify-self-start">{busy ? "Saving…" : submit}</Button>
      <p role={said && !said.ok ? "alert" : "status"} className={cx("rounded-[12px] px-3 py-2 font-semibold empty:hidden", said && !said.ok ? "border border-error-line bg-error-soft" : "border border-ok-line bg-ok-soft")}>
        {said ? <>{said.message}{said.ok && said.href && !go ? <> <Link href={said.href}>Open it</Link></> : null}</> : null}
      </p>
    </form>
  );
}
