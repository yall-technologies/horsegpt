"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { logBreedingAction } from "../actions/log-breeding";
import { BREEDING_STEPS } from "./animal-lines";
import { BirthFields } from "./birth-fields";
import { SireFields } from "./sire-fields";
import { StockForm } from "./stock-form";

const FIRST = "bred";

/** One breeding step for one mother, showing only what that step needs. */
export function BreedingForm({ stockId, today, sires, sexes }: { stockId: string; today: string; sires: { id: string; label: string }[]; sexes: string[] }) {
  const id = useId();
  const [step, setStep] = useState<string>(FIRST), [carrying, setCarrying] = useState("yes");
  return (
    <StockForm action={logBreedingAction} submit="Save" icon="check" hidden={{ id: stockId }} onDone={() => { setStep(FIRST); setCarrying("yes"); }}>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="What happened" htmlFor={`${id}-step`}>
          <Select id={`${id}-step`} name="step" value={step} onChange={(e) => setStep(e.target.value)}>
            {Object.entries(BREEDING_STEPS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </Select>
        </Field>
        <Field label="Day" htmlFor={`${id}-day`}><TextInput id={`${id}-day`} name="day" type="date" required defaultValue={today} max={today} /></Field>
        {step === "bred" && <SireFields sires={sires} />}
        {step === "bred" && (
          <Field label="Due" htmlFor={`${id}-due`} hint="Leave empty and it is worked out.">
            <TextInput id={`${id}-due`} name="due_on" type="date" aria-describedby={`${id}-due-hint`} />
          </Field>
        )}
        {step === "check" && (
          <Field label="Is she carrying?" htmlFor={`${id}-carry`}>
            <Select id={`${id}-carry`} name="carrying" value={carrying} onChange={(e) => setCarrying(e.target.value)}><option value="yes">Yes</option><option value="no">No</option></Select>
          </Field>
        )}
        {step === "check" && carrying === "yes" && <Field label="Due (if you know it)" htmlFor={`${id}-cdue`}><TextInput id={`${id}-cdue`} name="due_on" type="date" /></Field>}
        {step === "birth" && <BirthFields sexes={sexes} />}
      </div>
    </StockForm>
  );
}
