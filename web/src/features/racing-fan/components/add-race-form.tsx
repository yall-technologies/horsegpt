"use client";
import { useId } from "react";
import { Button } from "@core/ui/button";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { addRace } from "../actions/add-race";
import { DISTANCE_MAX, LINK_MAX, RACE_NO_MAX, TRACK_MAX, TYPE_MAX } from "../config/limits";
import { DISCIPLINES, SURFACES } from "../domain/race";
import { HorsesInput } from "./horses-input";
import { useKeptForm } from "./use-kept-form";

/** Add a race: the race itself, then its horses. */
export function AddRaceForm({ today }: { today: string }) {
  const { result, pending, formProps } = useKeptForm(addRace);
  const id = useId();
  const field = (name: string, label: string, input: object, hint?: string, className?: string) => (
    <Field label={label} htmlFor={`${id}-${name}`} hint={hint} className={className}>
      <TextInput id={`${id}-${name}`} name={name} autoComplete="off" aria-describedby={hint ? `${id}-${name}-hint` : undefined} {...input} />
    </Field>
  );
  const select = (name: string, label: string, options: readonly (readonly [string, string])[]) => (
    <Field label={label} htmlFor={`${id}-${name}`}>
      <Select id={`${id}-${name}`} name={name}>{options.map(([value, words]) => <option key={value} value={value}>{words}</option>)}</Select>
    </Field>
  );
  return (
    <form {...formProps} className="grid gap-5">
      <div className="grid items-start gap-4 md:grid-cols-3">
        {field("track", "Track", { required: true, maxLength: TRACK_MAX, placeholder: "Sample Downs" }, undefined, "md:col-span-2")}
        {field("raceNo", "Race number", { type: "number", min: 1, max: RACE_NO_MAX, required: true, defaultValue: 1, inputMode: "numeric" })}
        {field("date", "Date", { type: "date", required: true, defaultValue: today })}
        {field("time", "Post time (optional)", { type: "time" }, "Picks close then. Leave it empty if you don't know.")}
        {select("discipline", "Kind of racing", DISCIPLINES)}
        {field("distance", "Distance", { maxLength: DISTANCE_MAX }, "For example 6 f or 1 1/16 mi")}
        {select("surface", "Surface", Object.entries(SURFACES))}
        {field("raceType", "Kind of race (optional)", { maxLength: TYPE_MAX }, "For example Maiden, Allowance, Stakes")}
        {field("stream", "Live video link (optional)", { type: "url", maxLength: LINK_MAX }, "https link from the track or show. No betting sites.", "md:col-span-3")}
      </div>
      <HorsesInput />
      <div><Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving..." : "Save race"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}
