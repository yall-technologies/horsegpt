"use client";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@core/ui/button";
import { Card } from "@core/ui/card";

export type SaveAction = (form: FormData) => Promise<{ ok: boolean; error?: string } | undefined>;
type Status = { ok: boolean; text: string };

// The one short form every app uses to save a record: title, fields, one main button, and what happened.
export function SaveForm({ title, action, saved, failed, submit = "Save", disabled = false, keep = false, note, children }: {
  title?: string; action: SaveAction; saved: string; failed: string; submit?: string; disabled?: boolean;
  keep?: boolean; note?: string; children: ReactNode;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, start] = useTransition();

  function send(form: HTMLFormElement) {
    start(async () => {
      const res = await action(new FormData(form)).catch(() => undefined);
      if (res?.ok && !keep) form.reset();
      setStatus(res?.ok ? { ok: true, text: saved } : { ok: false, text: res?.error || failed });
    });
  }

  return (
    <Card>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); send(e.currentTarget); }}>
        {title ? <h2 className="text-[18px]">{title}</h2> : null}
        {children}
        {note ? <p className="text-[14px] text-muted">{note}</p> : null}
        <Button type="submit" variant="primary" className="w-full" disabled={disabled || busy}>{busy ? "Saving" : submit}</Button>
        {status ? <p role={status.ok ? "status" : "alert"} className={status.ok ? "text-[15px] text-ok" : "text-[15px] text-error"}>{status.text}</p> : null}
      </form>
    </Card>
  );
}
