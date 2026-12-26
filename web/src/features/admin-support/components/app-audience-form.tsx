"use client";
import { useId } from "react";
import { appAudienceAction } from "../services/app-audience-action";
import { ReasonForm } from "./reason-form";

export type Choice = { value: string; label: string };

/** Who an app is on for while its switch is on. Staff always see it. */
export function AppAudienceForm({ appKey, percent, roles, plans, roleChoices, planChoices }: {
  appKey: string; percent: number; roles: string[]; plans: string[]; roleChoices: Choice[]; planChoices: Choice[];
}) {
  const id = useId();
  return (
    <ReasonForm action={appAudienceAction} hidden={{ key: appKey }} idPrefix={id} rows={1} buttons={[{ value: "save", label: "Save who sees it", variant: "primary" }]}>
      <div className="field">
        <label htmlFor={`${id}-pct`}>Share of members, in percent</label>
        <input id={`${id}-pct`} name="percent" type="number" inputMode="numeric" min={1} max={100} className="input" defaultValue={percent} aria-describedby={`${id}-pct-about`} />
        <span id={`${id}-pct-about`} className="hint">100 is everybody. Below that, the same members keep it each time.</span>
      </div>
      <Ticks legend="Only these kinds of members (none ticked: every kind)" name="roles" choices={roleChoices} on={roles} />
      <Ticks legend="Only these plans (none ticked: every plan)" name="plans" choices={planChoices} on={plans} />
    </ReasonForm>
  );
}

function Ticks({ legend, name, choices, on }: { legend: string; name: string; choices: Choice[]; on: string[] }) {
  return (
    <fieldset className="grid gap-1">
      <legend className="font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-x-5">
        {choices.map((c) => (
          <label key={c.value} className="inline-flex min-h-11 items-center gap-2">
            <input type="checkbox" name={name} value={c.value} defaultChecked={on.includes(c.value)} className="h-5 w-5" />{c.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
