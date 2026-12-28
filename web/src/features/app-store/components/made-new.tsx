"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { BLANK_HEAD, partsFrom, type HeadDraft, type Part } from "../domain/made-draft-model";
import { STARTERS } from "../domain/made-starters";
import { iconNamed } from "../config/looks";
import { AppIcon } from "./app-icon";
import { MadeBuilder } from "./made-builder";
import { MadeDraftForm } from "./made-draft-form";

type Start = { head: HeadDraft; parts: Part[] };
const CARD = "flex min-h-14 w-full items-center gap-3 rounded-[16px] border border-line bg-card p-3 text-left hover:bg-soft";

/** First pick where to start, then build. */
export function MadeNew({ aiOn }: { aiOn: boolean }) {
  const [start, setStart] = useState<Start | null>(null);
  if (start) {
    return (
      <>
        <Button variant="ghost" size="sm" icon="chevronLeft" className="justify-self-start" onClick={() => setStart(null)}>Pick another start</Button>
        <MadeBuilder id={null} head={start.head} parts={start.parts} shared={false} whatChanged="" />
      </>
    );
  }
  return (
    <>
      {aiOn && <MadeDraftForm onDraft={(head, blocks) => setStart({ head, parts: partsFrom(blocks) })} />}
      <section aria-labelledby="starters-h" className="grid gap-3">
        <h2 id="starters-h">Start from one of these</h2>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {STARTERS.map((s) => (
            <li key={s.id}>
              <button type="button" className={CARD} onClick={() => setStart({ head: s.head, parts: partsFrom(s.blocks) })}>
                <AppIcon icon={iconNamed(s.head.icon)} tone={s.head.tone} />
                <span className="long-text min-w-0"><span className="block font-semibold">{s.title}</span><span className="block text-[14px] text-muted">{s.head.tagline}</span></span>
              </button>
            </li>
          ))}
        </ul>
        <Button className="justify-self-start" icon="plus" onClick={() => setStart({ head: BLANK_HEAD, parts: [] })}>Start with nothing</Button>
      </section>
    </>
  );
}
