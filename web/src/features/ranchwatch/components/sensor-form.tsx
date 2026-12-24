"use client";
import { useActionState } from "react";
import { Button } from "@core/ui/button";
import { CopyButton } from "@core/ui/copy-button";
import { addSensorAction, type AddSensorResult } from "../actions/add-sensor";
import { FIELD, SENSOR } from "../config/limits";

// Where a sensor sends its reports, with its key.
const DOOR = "/api/sensors";

export function SensorForm({ barns }: { barns: { id: string; name: string }[] }) {
  const [state, action, busy] = useActionState(addSensorAction, {} as AddSensorResult);
  return (
    <form action={action} className="grid gap-3" aria-label="Add a sensor">
      <label className="grid gap-1">Name<input className="input min-h-12" name="name" maxLength={FIELD.name} required /></label>
      <label className="grid gap-1">What it watches<input className="input min-h-12" name="watches" maxLength={SENSOR.watches} placeholder="Gate, trailer, water trough" required /></label>
      <label className="grid gap-1">Who gets the alerts
        <select className="input min-h-12" name="barn" defaultValue={barns[0]?.id ?? ""}>
          {barns.map((b) => <option key={b.id} value={b.id}>{b.name}: owner and managers, then the crew</option>)}
          <option value="">Only me</option>
        </select>
      </label>
      <Button type="submit" disabled={busy}>{busy ? "Adding…" : "Add sensor"}</Button>
      {state.error ? <p role="alert" className="text-error">{state.error}</p> : null}
      {state.key ? (
        <div role="status" className="grid gap-2 rounded-[14px] border border-line p-3">
          <p>Added. Put this key in the sensor or its hub now. We can&apos;t show it again.</p>
          <code className="long-text">{state.key}</code>
          <CopyButton text={state.key} label="Copy key" />
          <p>The sensor sends its reports to this address:</p>
          <CopyButton path={DOOR} label="Copy address" />
        </div>
      ) : null}
    </form>
  );
}
