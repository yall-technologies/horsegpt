"use client";
import { useId } from "react";
import { Field, Select } from "@/components/care/fields";
import { saveRouteAction } from "../../actions/save-route";
import { ActionForm } from "./action-form";
import { RouteFields } from "./route-fields";

export function RouteFromRide({ rides, visibility }: { rides: { id: string; name: string }[]; visibility: string }) {
  const id = useId();
  return (
    <ActionForm action={saveRouteAction} submit="Save route from ride" icon="check">
      <Field label="Use one of my rides" htmlFor={id}>
        <Select id={id} name="logId">{rides.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>
      </Field>
      <RouteFields visibility={visibility} defaultName="" />
    </ActionForm>
  );
}
