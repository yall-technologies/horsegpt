"use client";
import { useRef, useState } from "react";
import { Button } from "@core/ui/button";
import { addPhotosAction } from "../actions/add-photos";
import { sendPhotos } from "../domain/photo-upload";
import type { ActionResult } from "../domain/result";

/** Adds photos or PDFs to one record, straight from the camera or the phone's files. */
export function PhotoAdder({ recordId, animalId, title }: { recordId: string; animalId: string; title: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ActionResult>(null);
  async function add(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true); setResult(null);
    try {
      const sent = await sendPhotos([...list]);
      setResult(sent.ok ? await addPhotosAction(recordId, animalId, title, sent.files) : { ok: false, message: sent.error });
    } catch { setResult({ ok: false, message: "No signal. Nothing was added: try again when you're back online." }); }
    setBusy(false);
    if (input.current) input.current.value = "";
  }
  return (
    <div className="grid justify-items-start gap-3">
      <p>Photos, X-rays or a PDF from your vet. Whoever can see this record can open them. Where a photo was taken is removed.</p>
      <input ref={input} type="file" multiple accept="image/*,application/pdf" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void add(e.target.files)} />
      <Button icon="camera" variant="primary" disabled={busy} aria-busy={busy} onClick={() => input.current?.click()}>{busy ? "Adding…" : "Add photos"}</Button>
      {result && <p role={result.ok ? "status" : "alert"} className="font-semibold">{result.message}</p>}
    </div>
  );
}
