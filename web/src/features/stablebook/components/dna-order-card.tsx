import Link from "next/link";
import { fmtDay, ymdIn } from "@/lib/care-dates";
import { STAGE_WORDS, dollars, resultWords, stageOf, type DnaOrder, type Stage } from "../domain/dna-order";
import { DnaMailed, DnaNeverMind } from "./dna-forms";

const STEPS: Stage[] = ["asked", "arranged", "mailed", "result"];

/** One test the member asked for: where it stands and what is theirs to do next. */
export function DnaOrderCard({ order: o, lab, today, tz, pedigree }: { order: DnaOrder; lab: string; today: string; tz: string; pedigree: string }) {
  const stage = stageOf(o);
  return (
    <li className="grid gap-3 rounded-[16px] border border-line bg-card p-4" data-testid="dna-order">
      <p className="font-semibold long-text">{lab}, {dollars(o.price_cents)}</p>
      {stage === "stopped" ? <p>{STAGE_WORDS.stopped}</p> : (
        <ol className="grid gap-1">
          {STEPS.map((s) => <li key={s} aria-current={s === stage ? "step" : undefined} className={s === stage ? "notice font-semibold" : "text-muted"}>{STAGE_WORDS[s]}</li>)}
        </ol>
      )}
      <p className="text-muted">Asked on <span>{fmtDay(ymdIn(o.created_at, tz))}</span></p>
      {o.lab_number && <p className="long-text"><span className="font-semibold">Lab number: </span>{o.lab_number}</p>}
      {o.note && <p className="long-text whitespace-pre-wrap"><span className="font-semibold">Note from staff: </span>{o.note}</p>}
      {stage === "asked" && <DnaNeverMind order={o.id} />}
      {stage === "arranged" && <DnaMailed order={o.id} since={ymdIn(o.created_at, tz)} today={today} />}
      {stage === "result" && o.result && <>
        <p className="font-semibold">{resultWords(o.result)}</p>
        {o.result === "match" ? <p>Make new papers and they say the parents were checked.</p>
          : <p><Link href={pedigree} className="inline-flex min-h-12 items-center font-semibold underline">Correct the sire or dam on the pedigree page</Link> <span className="block">Or ask for another test.</span></p>}
      </>}
    </li>
  );
}
