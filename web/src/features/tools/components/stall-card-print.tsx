"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { buildCard, qrValue, startChoices, type CardSource, type StallCardChoices } from "../domain/stall-card";
import { PrintStyles } from "./print-styles";
import { StallCardFace } from "./stall-card-face";
import { useToolsRules } from "./tools-rules";

export type PrintHorse = { id: string; path: string; source: CardSource; saved: StallCardChoices | null };

/** Tick the horses, then print one card a page from each horse's saved choices. */
export function StallCardPrint({ horses, ready }: { horses: PrintHorse[]; ready: boolean }) {
  const rules = useToolsRules();
  const origin = useBrowserValue(() => window.location.origin, "");
  const [left, setLeft] = useState<string[]>([]);
  const picked = horses.filter((h) => !left.includes(h.id));
  return (
    <div className="grid gap-5">
      <PrintStyles />
      <div className="grid max-w-3xl gap-4" data-noprint>
        <p role="note" className="notice"><span className="font-semibold">Heads up: </span>A stall card shows phone numbers to anyone walking past the stall. Only put on numbers you&rsquo;re happy to share that way.</p>
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-semibold">Horses to print</legend>
          {horses.map((h) => (
            <label key={h.id} className="flex min-h-11 items-center gap-3 rounded-[12px] border border-line bg-card px-3 py-2">
              <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#095751]" checked={!left.includes(h.id)}
                onChange={(e) => setLeft(e.target.checked ? left.filter((x) => x !== h.id) : [...left, h.id])} />
              <span className="grid min-w-0">
                <span className="font-semibold long-text">{h.source.horse.callName}</span>
                {!h.saved && <span className="text-[14px] text-muted">No saved card yet: the starting choices are used.</span>}
              </span>
            </label>
          ))}
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" icon="file" disabled={!ready || !picked.length} onClick={() => window.print()}>Print the cards</Button>
          <Button onClick={() => setLeft(left.length ? [] : horses.map((h) => h.id))}>{left.length ? "Tick all" : "Untick all"}</Button>
        </div>
        <p aria-live="polite" className="text-muted">{picked.length ? <><span>Cards to print:</span> <span className="num">{picked.length}</span></> : "Tick at least one horse."}</p>
      </div>
      <div data-print data-testid="stall-print" className="grid max-w-2xl gap-5 print:block">
        {picked.map((h) => {
          const picks = startChoices(h.saved, h.source);
          const card = buildCard(h.source, picks);
          return <StallCardFace key={h.id} card={card} qr={picks.qr} value={qrValue(picks, card, origin ? `${origin}${h.path}` : "", rules.stallQr)} className="break-inside-avoid break-after-page last:break-after-auto" />;
        })}
      </div>
    </div>
  );
}
