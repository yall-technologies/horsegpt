"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { buttonClass } from "@core/ui/button";
import { addSeat } from "../actions/add-seat";
import { changeSeat } from "../actions/change-seat";
import { takeSeat } from "../actions/take-seat";
import type { SeatState } from "../domain/team-seats";

function Said({ state }: { state: SeatState }) {
  return state ? <p role={state.ok ? "status" : "alert"} className={state.ok ? "font-semibold" : "error-box"}>{state.message}</p> : null;
}

export function AddSeat({ sub, full }: { sub: string; full: boolean }) {
  const [state, act, busy] = useActionState(addSeat, null);
  if (full) return <p>Every seat is taken. Add a seat in Manage billing on the Plans page, or take one back.</p>;
  return (
    <form action={act} className="grid gap-3">
      <input type="hidden" name="sub" value={sub} />
      <div className="field"><label htmlFor="seat-email">Their email</label>
        <input id="seat-email" name="email" type="email" required autoComplete="off" className="input" /></div>
      <div className="field"><label htmlFor="seat-role">What they can do</label>
        <select id="seat-role" name="role" className="input" defaultValue="member">
          <option value="member">Use the plan</option><option value="manager">Use the plan and manage seats</option>
        </select></div>
      <Button type="submit" variant="primary" icon="invite" disabled={busy} className="justify-self-start">{busy ? "Saving…" : "Give a seat"}</Button>
      <Said state={state} />
    </form>
  );
}

export function SeatButtons({ seat, role, canSetRole }: { seat: string; role: string; canSetRole: boolean }) {
  const [state, act, busy] = useActionState(changeSeat, null);
  return (
    <form action={act} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="seat" value={seat} />
      {canSetRole && (role === "manager"
        ? <Button type="submit" size="sm" name="role" value="member" disabled={busy}>Stop managing seats</Button>
        : <Button type="submit" size="sm" name="role" value="manager" disabled={busy}>Let them manage seats</Button>)}
      <ConfirmButton name="role" value="remove" label="Take back" confirmLabel="Tap again to take the seat back" className={buttonClass("danger", "sm")} />
      <Said state={state} />
    </form>
  );
}

export function TakeSeat({ seat }: { seat: string }) {
  const [state, act, busy] = useActionState(takeSeat, null);
  return (
    <form action={act} className="grid gap-2">
      <input type="hidden" name="seat" value={seat} />
      <Button type="submit" variant="primary" icon="check" disabled={busy} className="justify-self-start">Take this seat</Button>
      <Said state={state} />
    </form>
  );
}
