"use client";
import { Button, Icon } from "@core/ui";
import { usd } from "@/lib/market/core";
import type { BoothLine } from "../domain/booth-queue";

/** What is in this sale, with how many of each. */
export function TillLines({ lines, count }: { lines: BoothLine[]; count: (line: BoothLine, by: number) => void }) {
  if (!lines.length) return <p className="text-muted">Tap something above to add it.</p>;
  return (
    <ul className="grid gap-2">
      {lines.map((l) => (
        <li key={l.variant} className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1 basis-40 long-text">{l.title}</span>
          <Button type="button" size="icon" aria-label={`One fewer ${l.title}`} onClick={() => count(l, -1)}>−</Button>
          <span className="w-8 text-center font-semibold num">{l.qty}</span>
          <Button type="button" size="icon" aria-label={`One more ${l.title}`} onClick={() => count(l, 1)}>+</Button>
          <span className="w-24 text-right num">{usd(l.price_cents * l.qty)}</span>
          <Button type="button" size="icon" variant="ghost" aria-label={`Take out ${l.title}`} onClick={() => count(l, -l.qty)}><Icon name="trash" /></Button>
        </li>
      ))}
    </ul>
  );
}
