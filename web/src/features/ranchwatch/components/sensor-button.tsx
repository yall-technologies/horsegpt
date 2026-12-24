"use client";
import { useActionState } from "react";
import { Button } from "@core/ui/button";
import { setSensorAction } from "../actions/set-sensor";

export function SensorButton({ id, name, act, label }: { id: string; name: string; act: "take" | "remove"; label: string }) {
  const [error, action, busy] = useActionState(setSensorAction, null);
  return (
    <form action={action}>
      <input type="hidden" name="sensor" value={id} />
      <input type="hidden" name="do" value={act} />
      <Button type="submit" variant="secondary" disabled={busy} aria-label={`${label}: ${name}`}>{label}</Button>
      {error ? <p role="alert" className="text-[15px] text-error">{error}</p> : null}
    </form>
  );
}
