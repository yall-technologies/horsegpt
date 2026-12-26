"use client";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { Field, Select, TextArea } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { PrintStyles } from "./print-styles";
import { DownloadQr, QrSvg, qrMatrix } from "./qr";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { HorseOptions } from "@/components/horses/horse-options";

type Mode = "horse" | "text" | "stall";
/** Longer text than this is refused: the code gets too fine to scan. */
const TEXT_MOST = 2000;
const PREVIEW = 240;
/** Characters of the text shown under the code. */
const CAPTION = 120;

// QR codes for a horse's HorseGPT page, any link or text, or a stall card.
export function QrMaker({ horses }: { horses: { id: string; name: string; path: string }[] }) {
  const id = useId();
  const [mode, setMode] = useState<Mode>(horses.length ? "horse" : "text");
  const [horse, setHorse] = useState(horses[0]?.id ?? "");
  const [text, setText] = useState("");
  const origin = useBrowserValue(() => window.location.origin, "");
  const h = horses.find((x) => x.id === horse);
  const typed = text.trim();
  // Letters with accents take more room, so a shorter text can still be too long for any code.
  const tooLong = mode === "text" && typed.length > 0 && (typed.length > TEXT_MOST || !qrMatrix(typed));
  const value = mode === "horse" ? (h && origin ? `${origin}${h.path}` : "") : mode === "text" && !tooLong ? typed : "";
  const label = mode === "horse" ? `QR code linking to ${h?.name ?? "the horse"}'s page` : "QR code for your text";
  const tabs: [Mode, string][] = [["horse", "A horse's page"], ["text", "Any link or text"], ["stall", "Stall card"]];
  return (
    <div className="grid gap-5 md:grid-cols-[1fr_auto]">
      <PrintStyles />
      <div className="grid content-start gap-4" data-noprint>
        <div className="flex flex-wrap gap-2" role="group" aria-label="What the QR code is for">
          {tabs.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}
              className={cx("min-h-12 rounded-[12px] border-[1.5px] px-4 font-semibold", mode === k ? "border-teal bg-teal text-white" : "border-line bg-card hover:bg-soft")}>{l}</button>
          ))}
        </div>
        {mode === "horse" && (horses.length ? (
          <Field label="Horse" htmlFor={`${id}-h`} hint="Scanning opens the horse's page in HorseGPT. People need to be signed-in members to see it.">
            <Select id={`${id}-h`} value={horse} onChange={(e) => setHorse(e.target.value)} aria-describedby={`${id}-h-hint`}>
              <HorseOptions horses={horses} />
            </Select>
          </Field>
        ) : <p className="text-muted">No horses yet. <Link href="/horses">Add a horse</Link> first.</p>)}
        {mode === "text" && (
          <Field label="Link or text" htmlFor={`${id}-t`} hint="A web address, a barn Wi-Fi note, a phone number… Shorter text scans better.">
            <TextArea id={`${id}-t`} value={text} rows={4} onChange={(e) => setText(e.target.value)} aria-describedby={`${id}-t-hint`} />
          </Field>
        )}
        <p role="alert" className="text-error">{tooLong ? "That's too much text for one QR code. Keep it to 2,000 characters or fewer." : ""}</p>
        {mode === "stall" && (
          <div className="grid gap-2">
            <p>A stall card&rsquo;s QR code holds the card&rsquo;s own text (contacts, vet, feeding, notes), so it can be read with no internet. Make it on the stall card page:</p>
            {horses.length ? <ul className="grid gap-1">{horses.map((x) => <li key={x.id}><Link href={`/tools/stall-card/${x.id}`} className="inline-flex min-h-11 items-center gap-1"><span>Stall card for</span> {x.name}</Link></li>)}</ul>
              : <p className="text-muted">No horses yet. <Link href="/horses">Add a horse</Link> first.</p>}
          </div>
        )}
        {mode !== "stall" && value && (
          <div className="flex flex-wrap gap-2">
            <DownloadQr text={value} fileName={mode === "horse" ? `${h?.name ?? "horse"}-page` : "qr-code"} />
            <Button icon="file" onClick={() => window.print()}>Print</Button>
          </div>
        )}
      </div>
      {mode !== "stall" && (
        <figure data-print className="grid content-start justify-items-center gap-2 rounded-[16px] border border-line bg-white p-4" data-testid="qr-preview">
          {value ? <QrSvg text={value} label={label} size={PREVIEW} /> : <div className="grid h-[240px] w-[240px] place-items-center rounded-[12px] border border-dashed border-line p-4 text-center text-muted">Your QR code shows here</div>}
          <figcaption className="max-w-[240px] text-center text-[14px] text-muted long-text">{mode === "horse" ? h?.name : value.slice(0, CAPTION)}</figcaption>
        </figure>
      )}
    </div>
  );
}
