"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { addPersonAction } from "../actions/trip-people";
import type { FormResult } from "../domain/form";
import { pairs, PERSON_ROLES } from "../domain/words";
import { TripMemberPick } from "./trip-member-pick";

export function TripPersonForm({ tripId, sharing }: { tripId: string; sharing: boolean }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(addPersonAction, null);
  const [who, setWho] = useState<"member" | "name">(sharing ? "member" : "name");
  const id = useId();
  return (
    <form action={run} onSubmit={onSubmit} key={s?.ok ? s.id : "person"} className="grid gap-3 py-2">
      <input type="hidden" name="trip" value={tripId} />
      {sharing ? (
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-semibold">Who are you adding?</legend>
          <div className="grid grid-cols-2 gap-2">
            {([["member", "A member"], ["name", "Just a name"]] as const).map(([v, l]) => (
              <label key={v} className={`flex min-h-12 items-center gap-2 rounded-[12px] border-[1.5px] px-3 font-semibold ${who === v ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
                <input type="radio" name="who" value={v} checked={who === v} onChange={() => setWho(v)} className="h-5 w-5 accent-[var(--color-teal)]" />{l}
              </label>
            ))}
          </div>
        </fieldset>
      ) : <input type="hidden" name="who" value="name" />}
      {who === "member" ? <TripMemberPick /> : (
        <Field label="Their name" htmlFor={`${id}-name`}><TextInput id={`${id}-name`} name="name" maxLength={80} /></Field>
      )}
      <Field label="What they're doing" htmlFor={`${id}-role`}>
        <Select id={`${id}-role`} name="role" defaultValue="helper">{pairs(PERSON_ROLES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
      </Field>
      {who === "member" && (
        <>
          <p className="text-[14.5px] text-muted">A driver, helper or hauler sees everything on the trip and can check in and mark horses. A rider, horse owner or someone following along sees the route, the check-ins and only their own horses.</p>
          <Field label="Can see it until (optional)" htmlFor={`${id}-until`}><TextInput id={`${id}-until`} name="until" type="date" /></Field>
        </>
      )}
      <Note result={s} />
      <Submit pending={pending} busy="Adding…" variant="secondary" icon="plus" className="justify-self-start">Add to the trip</Submit>
    </form>
  );
}
