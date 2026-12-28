"use client";
import { startTransition, useActionState } from "react";
import { Button } from "@core/ui";
import { RATINGS } from "../domain/desk-view";
import { rateTicketAction } from "../services/ticket-rate-action";
import type { FormState } from "./reason-form";

// "Did we fix it?" on a closed message. Sending again replaces the earlier answer.
export function TicketRating({ id, rating }: { id: string; rating: string | null }) {
  const [s, run, pending] = useActionState<FormState, FormData>(rateTicketAction, {});
  return (
    <form className="grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      const fd = new FormData(e.currentTarget);
      startTransition(() => run(fd));
    }}>
      <input type="hidden" name="id" value={id} />
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-[17px] font-semibold">Did we fix it?</legend>
        <div className="grid grid-cols-3 gap-2">
          {RATINGS.map(([k, label]) => (
            <label key={k} className="flex min-h-14 items-center justify-center gap-2 rounded-[12px] border border-line bg-card font-semibold">
              <input type="radio" name="rating" value={k} defaultChecked={rating === k} required className="h-5 w-5" /><span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor="rating-note">Anything to add? (optional)</label>
        <textarea id="rating-note" name="note" className="input text-[17px] md:text-base" rows={3} maxLength={500} />
      </div>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && <p role="status" className="font-semibold text-ok">{s.done}</p>}
      <Button type="submit" variant="primary" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">{pending ? "Sending…" : "Send my answer"}</Button>
    </form>
  );
}
