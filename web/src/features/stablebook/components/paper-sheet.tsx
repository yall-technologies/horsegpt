"use client";
import { PrintStyles } from "@/components/tools/print-styles";
import { QrSvg } from "@/components/tools/qr";
import { fmtDay } from "@/lib/care-dates";
import { Button, Photo } from "@core/ui";
import { CODE } from "../config/limits";
import { paperPage, showCode, type Paper } from "../domain/papers";
import { PaperFactsList } from "./paper-facts";

/** HorseGPT papers on one printed page. The owners are the ones today, so today's date stands beside them. owners is null when the names could not be read. */
export function PaperSheet({ paper: p, photo, owners, today, words, site }: { paper: Paper; photo: string | null; owners: string | null; today: string; words: string; site: string }) {
  const name = p.facts.name;
  return (
    <div className="grid gap-4">
      <PrintStyles />
      <div data-noprint><Button variant="primary" icon="file" onClick={() => window.print()}>Print the papers</Button></div>
      <article data-print data-testid="paper-sheet" aria-label={`HorseGPT papers for ${name}`} className="grid gap-4 rounded-[16px] border-2 border-ink bg-white p-5 text-ink">
        <header className="flex flex-wrap items-center gap-4 border-b-2 border-ink pb-3">
          <Photo src={photo} alt={`Photo of ${name}`} className="h-32 w-32 rounded-[12px] object-cover" />
          <div className="min-w-0"><p className="font-semibold">HorseGPT papers</p><h2 className="text-[28px] leading-tight long-text">{name}</h2>
            {p.facts.barn_name && <p className="text-[18px] long-text">{p.facts.barn_name}</p>}</div>
        </header>
        <PaperFactsList facts={p.facts} checked={p.dna_checked} breedPapers={p.breed_papers} />
        {owners === null ? <p role="alert" className="error-box">The owner&rsquo;s name didn&rsquo;t load. Reload before you print.</p>
          : <p className="long-text"><span className="font-semibold">Owner on</span> <span className="font-semibold">{fmtDay(today)}</span>: {owners || "Not listed"}</p>}
        <p><span>Papers made on</span> {fmtDay(p.created_at)}</p>
        <div className="flex flex-wrap items-center gap-4 [break-inside:avoid]">
          <QrSvg text={`${site}${paperPage(p.code)}`} label={`Code to check the papers for ${name}`} size={CODE.size} />
          <div className="min-w-0"><p className="text-[14px] text-muted">Code</p><p className="text-[20px] font-bold tabular-nums" data-testid="paper-code">{showCode(p.code)}</p><p>Scan to check these papers, or open this address:</p><p className="break-all">{`${site.replace(/^https?:\/\//, "")}${paperPage(p.code)}`}</p></div>
        </div>
        <p className="text-[14px] long-text">{words}</p>
      </article>
    </div>
  );
}
