"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { buttonClass } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { answerRequest } from "../actions/answer-request";
import { sendCash } from "../actions/send-cash";
import type { CashState } from "../domain/cash-types";

const small = buttonClass("secondary", "sm");

function Said({ s }: { s: CashState }) {
  if (s.error) return <p role="alert" className="error-box basis-full">{s.error}</p>;
  return s.done ? <p role="status" className="basis-full font-semibold text-ok">{s.done}</p> : null;
}

/** For the person asking: remind, mark it paid, or call it off. */
export function AskerActions({ id, canRemind, remindText }: { id: string; canRemind: boolean; remindText: string }) {
  const [s, run, busy] = useActionState<CashState, FormData>(answerRequest, {});
  return (
    <form action={run} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="request" value={id} />
      {canRemind
        ? <Button type="submit" size="sm" name="answer" value="remind" disabled={busy}>Remind</Button>
        : <span className="text-[14.5px] text-muted">{remindText}</span>}
      <ConfirmButton name="answer" value="paid_other_way" label="They paid me" confirmLabel="Tap again: they paid" className={small} />
      <ConfirmButton name="answer" value="cancelled" label="Call it off" confirmLabel="Tap again to call it off" className={small} />
      <Said s={s} />
    </form>
  );
}

/** For the person asked: pay it (once money is on), or say no. */
export function PayerActions({ id, amount, canPay }: { id: string; amount: string; canPay: boolean }) {
  const [answered, answer, busy] = useActionState<CashState, FormData>(answerRequest, {});
  const [paid, pay, paying] = useActionState<CashState, FormData>(sendCash, {});
  return (
    <div className="flex flex-wrap items-center gap-2">
      {canPay && (
        <form action={pay}>
          <input type="hidden" name="request" value={id} />
          <input type="hidden" name="key" value={`request:${id}`} />
          <ConfirmButton label={paying ? "Paying…" : `Pay ${amount}`} confirmLabel={`Tap again to pay ${amount}`} className={buttonClass("primary", "sm")} />
        </form>
      )}
      <form action={answer}>
        <input type="hidden" name="request" value={id} />
        <input type="hidden" name="answer" value="declined" />
        <ConfirmButton label={busy ? "Saving…" : "Say no"} confirmLabel="Tap again to say no" className={small} />
      </form>
      {!canPay && <p className="basis-full text-[14.5px] text-muted">Paying here isn&rsquo;t open yet. Settle up with them directly and they can mark it paid.</p>}
      <Said s={paid} />
      <Said s={answered} />
    </div>
  );
}
