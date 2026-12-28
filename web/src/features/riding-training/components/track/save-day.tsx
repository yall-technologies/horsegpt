"use client";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Field, FormNote, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { saveTrackAction } from "../../actions/save-track";
import type { FormResult } from "../../data/action-shared";
import { averageAccuracy, packedTrack } from "../../domain/send-ride";
import type { Tracked } from "../../domain/tracker-state";
import { Discard } from "./discard";

const LABEL_CHARS = 80;

/** The finished day: keep it, then cut it into rides on My day. */
export function SaveDay({ ride, onSaved, onDiscard }: { ride: Tracked; onSaved: () => void; onDiscard: () => void }) {
  const router = useRouter();
  const id = useId();
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<FormResult>(null);
  const save = async (f: FormData) => {
    setSaving(true);
    const { pts: points, breaks } = packedTrack(ride);
    let r: FormResult;
    try {
      r = await saveTrackAction({ clientRef: ride.clientRef, horse: ride.legs[0]?.horses[0] ?? "", label: String(f.get("label") ?? ""), points, breaks, accuracyM: averageAccuracy(ride) });
    } catch { r = { ok: false, message: "No signal, so the day isn't saved yet. It's kept on this phone: tap Save again when you're back online." }; }
    setSaving(false);
    setResult(r);
    if (r?.ok && r.id) { onSaved(); router.push(`/ride/day/${r.id}`); }
  };
  return (
    <form action={save} className="grid gap-4 rounded-[16px] border border-line bg-card p-4">
      <h2>Save this day</h2>
      <p className="text-muted">Next you cut it into rides and pick the horse for each.</p>
      <Field label="Name it (optional)" htmlFor={`${id}-label`}><TextInput id={`${id}-label`} name="label" maxLength={LABEL_CHARS} autoComplete="off" /></Field>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" icon="check" disabled={saving}>{saving ? "Saving…" : "Save and sort it"}</Button>
        <Discard what="day" onDiscard={onDiscard} />
      </div>
      <FormNote result={result} />
    </form>
  );
}
