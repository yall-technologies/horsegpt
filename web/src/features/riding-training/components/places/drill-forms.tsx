"use client";
import { useId } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { addDrillAction } from "../../actions/add-drill";
import { nameDrillAction } from "../../actions/name-drill";
import { ActionForm } from "./action-form";

export function NameDrill({ logId, fromMs, guess, drills, what }: { logId: string; fromMs: number; guess: string; drills: { id: string; name: string }[]; what: string }) {
  const id = useId();
  return (
    <ActionForm action={nameDrillAction} submit="Save drill" variant="secondary">
      <input type="hidden" name="logId" value={logId} />
      <input type="hidden" name="fromMs" value={fromMs} />
      <Field label={`Which drill was the ${what}?`} htmlFor={id}>
        <Select id={id} name="drill" defaultValue={guess}>
          {drills.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      </Field>
    </ActionForm>
  );
}

export function AddDrill() {
  const id = useId();
  return (
    <ActionForm action={addDrillAction} submit="Add to my drills" icon="plus">
      <Field label="Name of your drill" htmlFor={id}><TextInput id={id} name="label" required maxLength={60} autoComplete="off" /></Field>
    </ActionForm>
  );
}
