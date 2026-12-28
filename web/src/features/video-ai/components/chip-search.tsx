"use client";
import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { chipSearchAction, type ChipState } from "../actions/chip-search";
import { saveChipAction } from "../actions/save-chip";
import type { FormResult } from "../domain/form";
import type { HorseOption } from "./video-review-form";

import { need } from "@core/data/need";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { HorseOptions } from "@/components/horses/horse-options";

const BARCODE_MIN = 9;
type Detector = { detect: (src: ImageBitmapSource) => Promise<{ rawValue: string }[]> };
type DetectorCtor = (new (o: { formats: string[] }) => Detector) & { getSupportedFormats?: () => Promise<string[]> };

// Identify a horse by microchip: type the number (or read the barcode on the chip's sticker with the
// camera, where the browser can), search the horses you can see, and keep the number on one of yours.
export function ChipSearch({ horses }: { horses: HorseOption[] }) {
  const id = useId();
  const [state, search, searching] = useActionState<ChipState, FormData>(chipSearchAction, null);
  const [saved, save, saving] = useActionState<FormResult, FormData>(saveChipAction, null);
  const [chip, setChip] = useState("");
  const canScan = useBrowserValue(() => Boolean((window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector), false);
  const [scanNote, setScanNote] = useState<string | null>(null);
  const photo = useRef<HTMLInputElement>(null);


  async function scan(f: File | undefined) {
    setScanNote(null);
    const D = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
    if (!f || !D) return;
    try {
      const supported = (await D.getSupportedFormats?.()) ?? ["code_128", "code_39", "ean_13", "itf", "qr_code", "data_matrix"];
      const det = new D({ formats: supported });
      const found = await det.detect(await createImageBitmap(f));
      const digits = found.map((b) => b.rawValue.replace(/[^0-9A-Za-z]/g, "")).find((v) => v.length >= BARCODE_MIN);
      if (digits) { setChip(digits); setScanNote(`Read ${digits} from the barcode. Check it matches the sticker, then search.`); }
      else setScanNote("No barcode found in that photo. Get closer, fill the frame with the sticker, or type the number.");
    } catch {
      setScanNote("That photo couldn't be read. Type the number instead.");
    } finally {
      if (photo.current) photo.current.value = "";
    }
  }

  const notFound = state?.ok && state.hits.length === 0;
  return (
    <div className="grid gap-4">
      <form action={search} className="grid gap-3">
        <Field label="Microchip number" htmlFor={`${id}-chip`} hint="From a chip reader's screen, the vet's paperwork, or the barcode sticker that came with the chip.">
          <TextInput id={`${id}-chip`} name="chip" inputMode="numeric" autoComplete="off" value={chip} onChange={(e) => setChip(e.target.value)} placeholder="15 digits, e.g. 985 1120 0012 3456" maxLength={40} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" icon="search" disabled={searching}>{searching ? "Searching…" : "Find the horse"}</Button>
          {canScan && (
            <>
              <Button onClick={() => photo.current?.click()} icon="camera">Scan the sticker&apos;s barcode</Button>
              <input ref={photo} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => scan(e.target.files?.[0])} />
            </>
          )}
        </div>
        {scanNote && <p role="status" className="text-[15px]">{scanNote}</p>}
        {state && (
          <div role="status" aria-live="polite" className={`grid gap-2 rounded-[12px] border px-3 py-2 ${state.ok ? "border-line bg-card" : "border-[#E7B8B1] bg-error-soft"}`}>
            <p className="font-semibold">{state.message}</p>
            {state.hits.length > 0 && (
              <ul className="grid gap-1">
                {state.hits.map((h) => (
                  <li key={h.animalId} className="flex flex-wrap items-center gap-2">
                    <Icon name="horse" className="text-teal" />
                    {h.mine ? <Link href={`/care/${h.animalId}`}>{h.name}</Link> : <span>{h.name}</span>}
                    <span className="text-[14px] text-muted">{h.mine ? "Your horse" : "On HorseGPT, shared with you"}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </form>

      {notFound && horses.length > 0 && (
        <form action={save} className="grid gap-3 rounded-[14px] border border-line bg-side p-4">
          <h3 className="text-[17px]">Is this one of your horses? Keep the number on its record</h3>
          <input type="hidden" name="chip" value={state!.number} />
          <Field label="Horse" htmlFor={`${id}-horse`}>
            <Select id={`${id}-horse`} name="horse" defaultValue={need(horses[0], "horses[0]").id}>
              <HorseOptions horses={horses} />
            </Select>
          </Field>
          <div><Button type="submit" icon="check" disabled={saving}>{saving ? "Saving…" : `Save chip ${state!.number}`}</Button></div>
          <FormNote result={saved} />
        </form>
      )}
    </div>
  );
}
