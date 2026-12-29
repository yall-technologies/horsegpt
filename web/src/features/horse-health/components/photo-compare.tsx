"use client";
import Image from "next/image";
import { useId, useState } from "react";
import { Field, Select } from "@/components/care/fields";

export type DatedPhoto = { key: string; url: string; label: string };
const WIDE = 800, TALL = 600;

/** Two photos from two dates side by side: a wound healing, a hoof growing out, an X-ray then and now. */
export function PhotoCompare({ photos }: { photos: DatedPhoto[] }) {
  const id = useId();
  const [picked, setPicked] = useState([photos.at(-1)?.key ?? "", photos[0]?.key ?? ""]);
  return (
    <div className="grid grid-cols-2 gap-3">
      {["Before", "After"].map((side, i) => {
        const shown = photos.find((p) => p.key === picked[i]);
        return (
          <div key={side} className="grid min-w-0 content-start gap-2">
            <Field label={side} htmlFor={`${id}-${i}`}>
              <Select id={`${id}-${i}`} value={picked[i]} onChange={(e) => setPicked((p) => p.map((v, n) => (n === i ? e.target.value : v)))}>
                {photos.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </Select>
            </Field>
            {shown && <a href={shown.url} target="_blank" rel="noopener noreferrer" aria-label={`Open the ${side.toLowerCase()} photo: ${shown.label}`}>
              <Image src={shown.url} alt={shown.label} width={WIDE} height={TALL} unoptimized className="h-auto max-h-[60dvh] w-full rounded-[12px] border border-line bg-side object-contain" /></a>}
          </div>
        );
      })}
    </div>
  );
}
