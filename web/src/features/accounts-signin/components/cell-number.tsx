"use client";
import { useActionState, useRef, useState } from "react";
import { confirmCellCode } from "../actions/confirm-cell-code";
import { sendCellCode } from "../actions/send-cell-code";
import type { CellState } from "../domain/cell-actions-shared";
import { PhoneInput } from "./phone-input";
import { CodeEntry } from "./code-entry";
import { Button } from "@core/ui";
import { formatPhone, lastFour, type Country } from "../domain/phone";

// Account page, "Cell number" (Admin switch phone_signin): add a number or change it. A code is texted to the new number first.
export function CellNumber({ current, countries }: { current: string | null; countries: readonly Country[] }) {
  const [s, send, sending] = useActionState<CellState, FormData>(sendCellCode, {});
  const [c, confirm, checking] = useActionState<CellState, FormData>(confirmCellCode, {});
  const [open, setOpen] = useState(false);
  const [backAt, setBackAt] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const shown = c.done ?? current;
  const showCode = s.sent && (s.sentAt ?? 0) > backAt && !c.done;
  const editing = open || Boolean(s.error) || showCode;

  return (
    <div className="grid gap-3">
      {c.done && <p role="status" className="notice">Your cell number is saved. You can now sign in with a text code.</p>}
      <p>{shown ? <>Your number: <span className="font-semibold tabular-nums">{formatPhone(shown, countries)}</span></> : "You haven’t added a cell number yet. Add one to sign in with a text code instead of a password."}</p>
      {!editing && <div><Button type="button" variant="secondary" onClick={() => setOpen(true)}>{shown ? "Change number" : "Add my cell number"}</Button></div>}
      {editing && !showCode && (
        <form action={send} className="grid max-w-xl gap-4" noValidate>
          {s.error && <p role="alert" className="error-box">{s.error}</p>}
          <PhoneInput countries={countries} id="cell-phone" defaultPhone={s.fields?.phone} defaultCountry={s.fields?.country} invalid={s.field === "phone" || undefined}
            hint="We'll text a 6-digit code to check it's yours. One account per number." />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" disabled={sending}>{sending ? "Sending code…" : "Text me a code"}</Button>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </form>
      )}
      {showCode && s.sent && (
        <form ref={form} action={confirm} className="grid max-w-xl gap-4" noValidate>
          <input type="hidden" name="sent" value={s.sent} />
          <input type="hidden" name="sentAt" value={String(s.sentAt ?? "")} />
          <p>We sent a 6-digit code to <span className="font-semibold tabular-nums">{formatPhone(s.sent)}</span> (ending {lastFour(s.sent)}).</p>
          {c.error && <p role="alert" className="error-box">{c.error}</p>}
          <fieldset className="grid gap-2">
            <legend className="mb-1 font-semibold">Code</legend>
            <CodeEntry invalid={c.field === "code"} resetKey={c.error ?? ""} onFull={() => { if (!checking) form.current?.requestSubmit(); }} />
          </fieldset>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="primary" disabled={checking}>{checking ? "Checking…" : "Save number"}</Button>
            <Button type="button" variant="secondary" onClick={() => setBackAt(s.sentAt ?? Date.now())}>Use a different number</Button>
          </div>
          <p className="hint">Codes stop working after 10 minutes.</p>
        </form>
      )}
    </div>
  );
}
