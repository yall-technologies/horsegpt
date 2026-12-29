"use client";
import { useId } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { changeRace } from "../actions/change-race";
import { LINK_MAX } from "../config/limits";

/** Post time and video links. `time` is null once picks have closed, when it can no longer change. `place` names the race's time zone when the member is in another one. */
export function RaceDetailsForm({ cardId, time, place, stream, replay }: { cardId: string; time: string | null; place: string | null; stream: string | null; replay: string | null }) {
  const id = useId();
  const link = (name: string, label: string, value: string | null) => (
    <Field label={label} htmlFor={`${id}-${name}`} hint="https link from the track or show. No betting sites.">
      <TextInput id={`${id}-${name}`} name={name} type="url" maxLength={LINK_MAX} defaultValue={value ?? ""} aria-describedby={`${id}-${name}-hint`} autoComplete="off" />
    </Field>
  );
  return (
    <ActionForm action={changeRace} submit="Save post time and links" variant="secondary" hidden={{ card: cardId }}>
      {time !== null && (
        <Field label="Post time (optional)" htmlFor={`${id}-time`} hint={<>Picks close then. Leave it empty if you don&rsquo;t know.{place && <> <span>This is the time where the race is:</span> <span>{place}</span></>}</>}>
          <TextInput id={`${id}-time`} name="time" type="time" defaultValue={time} aria-describedby={`${id}-time-hint`} />
        </Field>
      )}
      {link("stream", "Live video link (optional)", stream)}
      {link("replay", "Replay link (optional)", replay)}
    </ActionForm>
  );
}
