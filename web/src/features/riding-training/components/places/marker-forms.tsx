"use client";
import { useId } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { renameMarkerAction } from "../../actions/rename-marker";
import { saveMarkerAction } from "../../actions/save-marker";
import { ActionForm } from "./action-form";
import { GpsForm, type GpsSettings } from "./gps-form";

export function AddMarker({ placeId, nextName, gps }: { placeId: string; nextName: string; gps: GpsSettings }) {
  const id = useId();
  return (
    <GpsForm action={saveMarkerAction} submit="Mark where I am standing" gps={gps}>
      <input type="hidden" name="placeId" value={placeId} />
      <Field label="Marker name" htmlFor={id}><TextInput id={id} key={nextName} name="name" required maxLength={40} defaultValue={nextName} autoComplete="off" /></Field>
    </GpsForm>
  );
}

export function ChangeMarker({ placeId, markerId, name, gps }: { placeId: string; markerId: string; name: string; gps: GpsSettings }) {
  const id = useId();
  return (
    <div className="grid gap-3">
      <ActionForm action={renameMarkerAction} submit={`Rename ${name}`} variant="secondary">
        <input type="hidden" name="markerId" value={markerId} />
        <Field label={`New name for ${name}`} htmlFor={id}><TextInput id={id} name="name" required maxLength={40} defaultValue={name} autoComplete="off" /></Field>
      </ActionForm>
      <GpsForm action={saveMarkerAction} submit={`Mark ${name} again here`} variant="secondary" gps={gps}>
        <input type="hidden" name="placeId" value={placeId} />
        <input type="hidden" name="markerId" value={markerId} />
      </GpsForm>
    </div>
  );
}
