"use client";
import { useActionState, useId } from "react";
import { useT } from "@core/i18n/client";
import { Button } from "@core/ui/button";
import { addSeat } from "../actions/add-seat";
import type { SeatState } from "../domain/team-seats";

// Holds one of the plan's seats for an email. They take it the next time they open HorseGPT with that email.
export function AddSeatForm({ planId }: { planId: string }) {
  const t = useT();
  const id = useId();
  const [state, action, busy] = useActionState<SeatState, FormData>(addSeat, {});
  return (
    <form action={action} className="grid max-w-xl gap-3" noValidate>
      <input type="hidden" name="plan" value={planId} />
      <div className="field">
        <label htmlFor={`${id}-e`}>{t("seats.email")}</label>
        <input id={`${id}-e`} name="email" type="email" autoComplete="off" required className="input min-h-14 md:min-h-12"
          aria-describedby={`${id}-h`} aria-invalid={state.error === "email" || undefined} />
        <span className="hint" id={`${id}-h`}>{t("seats.emailHint")}</span>
      </div>
      <div className="field">
        <label htmlFor={`${id}-r`}>{t("seats.role")}</label>
        <select id={`${id}-r`} name="role" className="input min-h-14 md:min-h-12" defaultValue="member">
          <option value="member">{t("seats.member")}</option>
          <option value="manager">{t("seats.managerLong")}</option>
        </select>
      </div>
      {state.error && <p role="alert" className="error-box">{t(`seats.err.${state.error}`)}</p>}
      {state.ok && <p role="status" className="notice font-semibold">{t("seats.added")}</p>}
      <Button type="submit" variant="primary" disabled={busy} className="w-full sm:w-auto sm:justify-self-start">{t("seats.add")}</Button>
    </form>
  );
}
