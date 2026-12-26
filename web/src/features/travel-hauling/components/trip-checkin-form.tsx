"use client";
import { useId } from "react";
import { TextArea } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { checkInAction } from "../actions/trip-updates";
import type { FormResult } from "../domain/form";
import { pairs, UPDATE_KINDS } from "../domain/words";
import { TripWhere } from "./trip-where";

type Kind = keyof typeof UPDATE_KINDS;
const WORDS: Partial<Record<Kind, string>> = { left: "We're on the road" };

/** The likely next check-ins up front, the rest behind "More check-ins". */
function nextKinds(roadStatus: string, headingHome: boolean): Kind[] {
  if (roadStatus === "planned") return ["left"];
  if (roadStatus === "on_road") return ["stopped", "back_on_road", headingHome ? "home" : "arrived"];
  return roadStatus === "arrived" ? ["heading_home", "home"] : [];
}

export function TripCheckInForm({ tripId, roadStatus, headingHome }: { tripId: string; roadStatus: string; headingHome: boolean }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(checkInAction, null);
  const id = useId();
  const next = nextKinds(roadStatus, headingHome);
  const button = (kind: Kind, variant: "primary" | "secondary") => (
    <Submit key={kind} name="kind" value={kind} pending={pending} busy="Sending…" variant={variant}>{WORDS[kind] ?? UPDATE_KINDS[kind]}</Submit>
  );
  return (
    <form action={run} onSubmit={onSubmit} key={s?.ok ? s.id : "check-in"} className="grid gap-3">
      <input type="hidden" name="trip" value={tripId} />
      {next.length > 0 && <div className="flex flex-wrap gap-2">{next.map((k, i) => button(k, i ? "secondary" : "primary"))}</div>}
      <div className="field">
        <label htmlFor={id}>Note with your check-in (optional)</label>
        <TextArea id={id} name="note" maxLength={500} />
      </div>
      <TripWhere />
      <details className="rounded-[12px] border border-line bg-card px-3 py-1">
        <summary className="min-h-11 cursor-pointer content-center font-semibold text-teal">More check-ins</summary>
        <div className="flex flex-wrap gap-2 py-2">{pairs(UPDATE_KINDS).filter(([k]) => !next.includes(k)).map(([k]) => button(k, "secondary"))}</div>
      </details>
      <Note result={s} />
    </form>
  );
}
