"use client";
import type { ReactNode } from "react";
import { PrintStyles } from "@/components/tools/print-styles";
import { Badge, Button, Photo } from "@core/ui";
import type { HorseNumber } from "../domain/horse-number";
import { NUMBER_KINDS, wordFor } from "../domain/horse-words";
import { SIDES, markWords, type IdPhoto } from "../domain/id-photo";
import type { PaperState } from "../domain/paper-state";
import { MarkedPhoto } from "./marked-photo";

export type Passport = { name: string; callName: string | null; photo: string | null; facts: [string, string | null][]; numbers: HorseNumber[]; papers: [string, PaperState, string | null][] | null; photos: IdPhoto[] };
const H = ({ children }: { children: ReactNode }) => <h3 className="border-b-2 border-ink pb-1 text-[17px] font-bold">{children}</h3>;

/** Everything that identifies the horse on one printed sheet. papers is null when this person may not see them. */
export function PassportCard({ passport: p }: { passport: Passport }) {
  return (
    <div className="grid gap-4">
      <PrintStyles />
      <div data-noprint><Button variant="primary" icon="file" onClick={() => window.print()}>Print the passport</Button></div>
      <article data-print data-testid="passport" aria-label={`Passport for ${p.callName || p.name}`} className="grid gap-5 rounded-[16px] border-2 border-ink bg-white p-5 text-ink">
        <header className="flex flex-wrap items-center gap-4">
          <Photo src={p.photo} alt={`Photo of ${p.name}`} className="h-32 w-32 rounded-[12px] object-cover" />
          <div className="min-w-0"><h2 className="text-[28px] leading-tight long-text">{p.name}</h2>{p.callName && <p className="text-[18px] long-text">Called {p.callName}</p>}</div>
        </header>
        <dl className="grid grid-cols-2 gap-x-5 gap-y-2 sm:grid-cols-3">
          {p.facts.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-[14px] text-muted">{label}</dt><dd className="font-semibold long-text">{value || "Not filled in"}</dd></div>)}
        </dl>
        <section className="grid gap-2"><H>Numbers</H>
          {p.numbers.length ? <ul className="grid gap-1 sm:grid-cols-2">{p.numbers.map((n) => <li key={n.id} className="long-text">{[wordFor(NUMBER_KINDS, n.kind), n.registry].filter(Boolean).join(", ")}: <span className="font-semibold tabular-nums">{n.value}</span></li>)}</ul> : <p className="text-muted">None filled in.</p>}
        </section>
        {p.papers && (
          <section className="grid gap-2"><H>Papers</H>
            <ul className="grid gap-2" data-testid="paper-states">{p.papers.map(([label, state, dates]) => <li key={label} className="flex flex-wrap items-center gap-2"><span className="font-semibold">{label}</span><Badge tone={state.tone}>{state.words}</Badge>{dates && <span className="text-muted">{dates}</span>}</li>)}</ul>
          </section>
        )}
        {p.photos.length > 0 && (
          <section className="grid gap-3"><H>ID photos and marks</H>
            <ul className="grid gap-4 sm:grid-cols-2">
              {p.photos.map((x) => {
                const side = SIDES.find(([k]) => k === x.side)?.[1] ?? "";
                return (
                  <li key={x.id} className="grid content-start gap-2 [break-inside:avoid]"><p className="font-semibold">{side}</p>
                    {x.url && <MarkedPhoto url={x.url} alt={`${p.name}, ${side.toLowerCase()}`} marks={x.marks} />}
                    {x.marks.length > 0 && <ol className="list-decimal pl-6">{x.marks.map((m, i) => <li key={i} className="long-text">{markWords(m)}</li>)}</ol>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </article>
    </div>
  );
}
