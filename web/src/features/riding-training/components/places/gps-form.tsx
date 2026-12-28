"use client";
import { useState, type ReactNode } from "react";
import type { FormResult } from "../../data/action-shared";
import type { Units } from "../../domain/ride-core";
import { ActionForm } from "./action-form";
import { collectReadings } from "./position";
import { shortDist } from "./words";

export type GpsSettings = { samples: number; ignoreM: number; units: Units };

/** A form that saves where you are standing: it reads GPS several times first. There is no way to type a position. */
export function GpsForm({ action, submit, gps, variant, children }: {
  action: (prev: FormResult, f: FormData) => Promise<FormResult>; submit: string; gps: GpsSettings; variant?: "primary" | "secondary"; children?: ReactNode;
}) {
  const [progress, setProgress] = useState("");
  const collectThen = async (prev: FormResult, f: FormData): Promise<FormResult> => {
    try {
      const readings = await collectReadings(gps.samples, gps.ignoreM, (good, acc) =>
        setProgress(`Stand still. Reading ${good} of ${gps.samples}. Your phone says it is within about ${shortDist(acc, gps.units)}.`));
      f.set("readings", JSON.stringify(readings));
    } catch (e) {
      setProgress("");
      return { ok: false, message: (e as Error).message };
    }
    setProgress("");
    return action(prev, f);
  };
  return (
    <ActionForm action={collectThen} submit={submit} icon="pin" variant={variant}>
      {children}
      <p role="status" aria-live="polite" className={progress ? "text-muted" : "sr-only"}>{progress}</p>
    </ActionForm>
  );
}
