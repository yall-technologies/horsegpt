"use client";
import { startTransition, useActionState, useId, type FormEvent, type ReactNode } from "react";
import { Button } from "@core/ui";
import { useReasonMin } from "@features/admin-support";
import { useT } from "@core/i18n/client";

export type StudioFormState = { error?: string; done?: string };

export function StudioReasonForm({ action, hidden, submit, children, extra }: {
  action: (s: StudioFormState, f: FormData) => Promise<StudioFormState>;
  hidden: Record<string, string>; submit: string; children?: ReactNode; extra?: ReactNode;
}) {
  const min = useReasonMin();
  const t = useT();
  const [s, run, pending] = useActionState<StudioFormState, FormData>(action, {});
  const id = useId();
  if (s.done) return <p role="status" className="rounded-[12px] border border-ok-line bg-ok-soft px-4 py-3 font-semibold text-ok">{s.done}</p>;
  return (
    <form onSubmit={(e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (pending) return;
      const fd = new FormData(e.currentTarget);
      startTransition(() => run(fd));
    }} className="grid gap-2">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {children}
      {extra}
      <div className="field">
        <label htmlFor={`${id}-reason`}>{t("studio.reason")}</label>
        <textarea id={`${id}-reason`} name="reason" className="input" rows={2} required minLength={min} maxLength={500} />
      </div>
      <Button type="submit" disabled={pending}>{submit}</Button>
    </form>
  );
}
