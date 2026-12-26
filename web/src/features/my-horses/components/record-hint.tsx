"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { answerRecord } from "../actions/answer-record";
import type { StoryState } from "../domain/milestone";
import { recordPage } from "../domain/pedigree";
import type { RecordHit } from "../domain/record-match";
import { Said } from "./said";

/** Asks whether a registry record is this horse. Nothing is tied together until an owner says yes. */
export function RecordHint({ animalId, name, tied, hits }: { animalId: string; name: string; tied: string | null; hits: RecordHit[] }) {
  const [s, answer, busy] = useActionState<StoryState, FormData>(answerRecord, null);
  const hidden = (record: string, percent?: number) => <><input type="hidden" name="animal" value={animalId} /><input type="hidden" name="record" value={record} />{percent !== undefined && <input type="hidden" name="percent" value={percent} />}</>;
  return (
    <div className="grid gap-3" data-testid="record-hint">
      <Said s={s} />
      {tied ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-line bg-card p-4">
          <p>Tied to registry record <Link href={recordPage(tied, name)} className="font-semibold underline">{tied}</Link>. Its ancestors show on the pedigree.</p>
          <form action={answer}>{hidden(tied)}<Button type="submit" name="answer" value="no" disabled={busy}>That&rsquo;s the wrong record</Button></form>
        </div>
      ) : hits.length === 0 ? <p className="text-muted">No registry record matches this horse&rsquo;s whole name, foaling year and sex.</p> : (
        <ul className="grid gap-3">{hits.map((h) => (
          <li key={h.id} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
            <div><p className="font-semibold">Is this your horse? <span className="rounded-[6px] bg-gold-soft px-1.5 tabular-nums">Suggested, {h.percent}%</span></p>
              <p><Link href={recordPage(h.id, h.name)} className="inline-flex min-h-11 items-center font-semibold underline long-text">{h.name}</Link> {h.line}</p><p className="text-[15px] text-muted">What agrees: {h.same.join(", ")}.</p></div>
            <form action={answer} className="flex flex-wrap gap-2">{hidden(h.id, h.percent)}<Button type="submit" name="answer" value="yes" variant="primary" disabled={busy}>Yes, that&rsquo;s my horse</Button><Button type="submit" name="answer" value="no" disabled={busy}>No</Button></form>
          </li>))}</ul>
      )}
    </div>
  );
}
