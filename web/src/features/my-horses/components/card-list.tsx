"use client";
import Link from "next/link";
import { useActionState } from "react";
import { CopyField } from "@/components/barn/copy-field";
import { fmtDay } from "@/lib/care-dates";
import { Button } from "@core/ui";
import { stopCard } from "../actions/stop-card";
import { PARTS, cardPage, type HorseCard } from "../domain/card";
import { cardCode, pedigreeCode } from "../domain/card-code";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

/** The cards that still open, each with its link, how often it was opened, and a way to close it. */
export function CardList({ cards, site }: { cards: HorseCard[]; site: string }) {
  const [s, stop, stopping] = useActionState<StoryState, FormData>(stopCard, null);
  return (
    <div className="grid gap-3">
      <Said s={s} />
      {cards.length === 0 && <p>No open cards.</p>}
      <ul className="grid gap-3" data-testid="cards">
        {cards.map((c) => (
          <li key={c.id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
            <div><p className="font-semibold long-text">{c.label}</p>
              <p className="text-muted">Opens through {fmtDay(c.ends_on)}. Opened {c.opens} {c.opens === 1 ? "time" : "times"}. Shows {["photo and looks", ...PARTS.filter(([k]) => c.parts.includes(k)).map(([, w]) => w.toLowerCase())].join(", ")}.</p></div>
            <CopyField label={`Link for ${c.label}`} value={`${site}${cardPage(c.token)}`} />
            <details><summary className="flex min-h-12 cursor-pointer items-center font-semibold underline">Show it on your website</summary>
              <p className="mb-2">Paste this code into your page. It shows the horse as a picture that opens the card, and stops when the card closes.</p>
              <CopyField label={`Website code for ${c.label}`} value={cardCode(`${site}${cardPage(c.token)}`, `Horse card for ${c.label}`)} />
              {c.parts.includes("pedigree") && <div className="mt-3"><CopyField label={`Pedigree code for ${c.label}`} value={pedigreeCode(`${site}${cardPage(c.token)}`, `Pedigree on the horse card for ${c.label}`)} /></div>}</details>
            <div className="flex flex-wrap items-center gap-3">
              <Link href={cardPage(c.token)} prefetch={false} className="inline-flex min-h-12 items-center font-semibold underline">Open it</Link>
              <form action={stop}><input type="hidden" name="card" value={c.id} /><Button type="submit" disabled={stopping} aria-label={`Close the card for ${c.label}`}>Close</Button></form>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
