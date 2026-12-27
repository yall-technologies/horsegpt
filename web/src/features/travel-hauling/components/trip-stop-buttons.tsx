"use client";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { moveStopAction } from "../actions/move-stop";
import { reachStopAction } from "../actions/reach-stop";
import type { FormResult } from "../domain/form";

type Props = { tripId: string; rowId: string; name: string };
const Ids = ({ tripId, rowId }: Props) => <><input type="hidden" name="trip" value={tripId} /><input type="hidden" name="row" value={rowId} /></>;

export function TripStopReach({ reached, ...p }: Props & { reached: boolean }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(reachStopAction, null);
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-2">
      <Ids {...p} />
      <input type="hidden" name="yes" value={reached ? "0" : "1"} />
      <Submit pending={pending} busy="Saving…" variant="secondary" icon={reached ? undefined : "check"} className="justify-self-start">
        {reached ? "Not there yet" : "We're here"}<span className="sr-only">: {p.name}</span>
      </Submit>
      <Note result={s} />
    </form>
  );
}

export function TripStopMove({ first, last, ...p }: Props & { first: boolean; last: boolean }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(moveStopAction, null);
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-2">
      <Ids {...p} />
      <div className="flex flex-wrap gap-2">
        {!first && <Submit name="by" value="up" pending={pending} busy="Moving…" variant="ghost">Move up<span className="sr-only">: {p.name}</span></Submit>}
        {!last && <Submit name="by" value="down" pending={pending} busy="Moving…" variant="ghost">Move down<span className="sr-only">: {p.name}</span></Submit>}
      </div>
      {s && !s.ok && <Note result={s} />}
    </form>
  );
}
