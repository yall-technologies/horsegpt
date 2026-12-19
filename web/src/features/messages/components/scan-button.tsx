"use client";
import { useId } from "react";
import { Icon, buttonClass, cx } from "@core/ui";
import { shrinkImage } from "./shrink-image";
import type { useUploader } from "./use-uploader";

// "Scan": the back camera takes a picture of a paper (Coggins, entry form, vet bill), which is turned black and white
// with stronger ink and sent as a photo named Scan <date>.
export function ScanButton({ up, photoPx }: { up: ReturnType<typeof useUploader>; photoPx: number }) {
  const id = useId();
  async function onPick(input: HTMLInputElement) {
    const f = input.files?.[0];
    if (!f) return;
    const name = `Scan ${new Date().toISOString().split("T")[0]}.jpg`;
    await up.run(async () => [{ kind: "photo", path: await up.put(await shrinkImage(f, photoPx, true), name), name }]);
    input.value = "";
  }
  return (
    <>
      <input id={id} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void onPick(e.currentTarget)} />
      <label htmlFor={id} className={cx(buttonClass("secondary", "md", "min-h-12"), up.busy && "pointer-events-none opacity-60")}><Icon name="file" size={18} />Scan</label>
    </>
  );
}
