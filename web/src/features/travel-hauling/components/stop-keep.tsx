"use client";
import { useActionState } from "react";
import { Note, Submit } from "@/components/travel/ui";
import { keepStopAction } from "../actions/keep-stop";
import type { FormResult } from "../domain/form";

export function StopKeep({ stopId, kept }: { stopId: string; kept: boolean }) {
  const [s, run] = useActionState<FormResult, FormData>(keepStopAction, null);
  return (
    <form action={run} className="grid gap-1">
      <input type="hidden" name="stop" value={stopId} />
      <input type="hidden" name="keep" value={kept ? "0" : "1"} />
      <Submit busy="Saving…" variant={kept ? "primary" : "secondary"} icon="bookmark" className="justify-self-start">{kept ? "Saved" : "Save this stop"}</Submit>
      {s && !s.ok && <Note result={s} />}
    </form>
  );
}
