"use client";
import { useEffect, useRef, useState } from "react";
import type { Decisions, Extraction, Proposal, Step } from "../../domain/extract-core";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import { FactGrid } from "../records/fact-grid";
import { QuoteBox } from "../records/quote-box";
import { Rich } from "../records/rich";
import { Confidence, SourceTags } from "../records/source-tag";
import { LIST } from "../../config/limits";

export type ReviewState = { answered: number; total: number; done: boolean; saving: boolean; saved: boolean };

// The chat-style review after reading the files: one question at a time with big tap answers.
// Nothing is saved until the member taps Save; then only what they said yes to is written.
export function UploadReview({ uploadId, proposal, extractions = [], onState, onSaved, saveRef }: {
  uploadId: string; proposal: Proposal; extractions?: Extraction[];
  onState?: (s: ReviewState) => void;
  onSaved?: (recordId: string | null) => void;
  saveRef?: React.MutableRefObject<(() => void) | null>;
}) {
  const steps = proposal.steps;
  const [answers, setAnswers] = useState<Decisions>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ recordId: string | null; note?: string | null } | null>(null);
  const currentRef = useRef<HTMLHeadingElement>(null);
  const firstAnswer = useRef(true);

  const rejected = answers.horse === "no";
  const open = steps.filter((s) => !answers[s.id] || s.id === editing);
  const current = rejected ? null : (editing ? steps.find((s) => s.id === editing) : open[0]) ?? null;
  const answered = steps.filter((s) => answers[s.id]).length;
  const done = !rejected && answered === steps.length;

  useEffect(() => { onState?.({ answered, total: steps.length, done, saving, saved: Boolean(saved) }); }, [answered, steps.length, done, saving, saved, onState]);
  useEffect(() => {
    if (firstAnswer.current) { firstAnswer.current = false; return; }
    currentRef.current?.focus();
  }, [current?.id]);

  function answer(step: Step, id: string) {
    setAnswers((a) => ({ ...a, [step.id]: id }));
    setEditing(null);
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/uploads/${uploadId}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decisions: answers, proposal, extractions }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "That didn't save. Try again.");
      setSaved({ recordId: data.recordId ?? null, note: data.resultsNote });
      onSaved?.(data.recordId ?? null);
    } catch (e) {
      setError(navigator.onLine ? (e as Error).message : "No signal. Your answers are still here. Tap Save again when you're back online.");
    } finally {
      setSaving(false);
    }
  }
  useEffect(() => { if (saveRef) saveRef.current = done && !saved ? save : null; });

  const n = (s: Step) => steps.indexOf(s) + 1;

  return (
    <div className="grid grid-cols-1 gap-3">
      <p className="flex items-start gap-2 text-[15.5px] text-muted"><Icon name="check" className="mt-1" />{proposal.checked}</p>
      <p className="text-[17px] leading-relaxed md:text-[16.5px]"><Rich text={proposal.intro} /></p>
      <span className="sr-only" aria-live="polite">{done ? "All checked. Ready to save." : current ? `Check ${n(current)} of ${steps.length}: ${current.title}` : ""}</span>

      <ol className="grid grid-cols-1 gap-3">
        {steps.map((s) => {
          const a = answers[s.id];
          if (s === current) return <li key={s.id}><StepCard step={s} n={n(s)} headingRef={currentRef} onAnswer={(id) => answer(s, id)} chosen={a} /></li>;
          if (!a) return null;
          const label = s.answers.find((x) => x.id === a)?.label ?? a;
          return (
            <li key={s.id} className="flex items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-2">
              <Icon name="check" className="text-ok" />
              <p className="min-w-0 flex-1 text-[15.5px]"><span className="font-semibold">{n(s)}. {s.title}</span> <span className="text-muted">· {label}</span></p>
              {!saved && <button type="button" onClick={() => setEditing(s.id)} className="min-h-12 rounded-[10px] px-3 font-semibold text-teal-dark underline underline-offset-4 hover:bg-soft"
                aria-label={`Change answer to ${s.title}`}>Change</button>}
            </li>
          );
        })}
      </ol>

      {rejected && (
        <div className="rounded-[16px] border border-line bg-side p-4">
          <p className="font-semibold">OK, nothing is saved.</p>
          <p className="mt-1 text-muted">Tell me which horse these papers are for in the box below, and I&apos;ll check again.</p>
        </div>
      )}

      {done && !saved && (
        <div className="grid grid-cols-1 gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
          <p className="text-[17px] font-semibold">That&apos;s everything. Ready to save?</p>
          <p className="text-muted">Only what you said yes to is saved, each fact with its source. You can undo it from the upload later.</p>
          {error && <ErrorState title="Not saved yet" body={error} onRetry={save} retryLabel="Save again" />}
          <button type="button" onClick={save} disabled={saving} aria-busy={saving}
            className="inline-flex min-h-14 items-center justify-center gap-2 rounded-[12px] bg-teal px-6 text-[17px] font-semibold text-white hover:bg-teal-dark disabled:opacity-60 md:min-h-12 md:justify-self-start">
            <Icon name="check" />{saving ? "Saving…" : proposal.subject ? `Save to ${proposal.subject}'s page` : "Save"}
          </button>
        </div>
      )}

      {saved && (
        <div role="status" className="grid grid-cols-1 gap-3 rounded-[16px] border border-line bg-side p-4 md:p-5">
          <p className="flex items-start gap-2 text-[17px]"><Icon name="check" className="mt-1 text-ok" />
            <span><strong>Saved.</strong> {saved.recordId ? `${proposal.counts.creates} new pages, ${proposal.counts.links} linked, ${proposal.counts.duplicates} duplicates avoided.` : "Nothing was added."}</span></p>
          {saved.note && <p className="text-muted">{saved.note}</p>}
          {saved.recordId && <ButtonLink href={`/horses/a-${saved.recordId}`} variant="primary" className="md:justify-self-start" icon="chevronRight">Open {proposal.subject}</ButtonLink>}
        </div>
      )}
    </div>
  );
}

function StepCard({ step, n, onAnswer, chosen, headingRef }: {
  step: Step; n: number; onAnswer: (id: string) => void; chosen?: string; headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const [showRows, setShowRows] = useState(false);
  const [all, setAll] = useState(false);
  const rows = step.rows ?? [];
  const shown = all ? rows : rows.slice(0, LIST.reviewRows);
  return (
    <section aria-labelledby={`step-${step.id}`} className="grid grid-cols-1 gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h3 id={`step-${step.id}`} ref={headingRef} tabIndex={-1} className="text-[19px] outline-none md:text-[18px]">{n}. {step.title}</h3>
        <SourceTags sources={step.sources} />
      </div>
      {step.facts && <FactGrid facts={step.facts} cols="2" lined />}
      {step.text && (
        <p className="text-[16.5px] leading-relaxed md:text-[16px]"><Rich text={step.text} /> <Confidence value={step.confidence} /></p>
      )}
      {step.quote && <QuoteBox label={step.quote.label} text={step.quote.text} />}
      {step.stats && (
        <ul className="grid grid-cols-1 gap-1.5">
          {step.stats.map((s) => (
            <li key={s.text} className="flex gap-3 text-[15.5px]"><span className="w-10 shrink-0 text-right text-[20px] font-bold leading-tight num">{s.n}</span><span className="pt-0.5">{s.text}</span></li>
          ))}
        </ul>
      )}
      {step.note && <p className="rounded-[12px] bg-side px-3.5 py-2.5 text-[15.5px]">{step.note}</p>}
      {rows.length > 0 && showRows && (
        <div className="overflow-x-auto rounded-[12px] border border-line">
          <table className="w-full border-collapse text-left text-[14.5px] num">
            <caption className="sr-only">Every placing on the report</caption>
            <thead><tr className="bg-soft text-[13px] text-muted">
              <th scope="col" className="px-3 py-2 font-semibold">Date</th><th scope="col" className="px-3 py-2 font-semibold">Show</th>
              <th scope="col" className="px-3 py-2 font-semibold">Place</th><th scope="col" className="px-3 py-2 text-right font-semibold">Money</th>
              <th scope="col" className="hidden px-3 py-2 font-semibold md:table-cell">Rider</th><th scope="col" className="px-3 py-2 font-semibold">Status</th>
            </tr></thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="whitespace-nowrap px-3 py-2">{r.date}</td><td className="px-3 py-2">{r.show}</td><td className="whitespace-nowrap px-3 py-2">{r.place}</td>
                  <td className="px-3 py-2 text-right">{r.money}</td><td className="hidden px-3 py-2 md:table-cell">{r.rider}</td>
                  <td className="px-3 py-2">{r.dup ? "Already here" : "New"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > LIST.reviewRows && (
            <button type="button" onClick={() => setAll((v) => !v)} className="min-h-12 w-full border-t border-line font-semibold text-teal-dark hover:bg-soft">
              {all ? "Show fewer" : `Show all ${rows.length}`}
            </button>
          )}
        </div>
      )}
      <div className="mt-1 flex flex-wrap gap-2.5">
        {step.answers.map((a) => (
          <button key={a.id} type="button" onClick={() => onAnswer(a.id)} aria-pressed={chosen === a.id}
            className={cx("inline-flex min-h-14 items-center gap-2 rounded-full border-[1.5px] px-6 text-[17px] font-semibold md:min-h-[52px] md:text-[16.5px]",
              a.primary ? "border-teal bg-teal text-white hover:bg-teal-dark" : "border-line bg-card text-ink hover:bg-soft")}>
            {a.primary && <Icon name="check" />}{a.label}
          </button>
        ))}
        {rows.length > 0 && (
          <button type="button" onClick={() => setShowRows((v) => !v)} aria-expanded={showRows}
            className="inline-flex min-h-14 items-center gap-2 rounded-full border-[1.5px] border-line bg-card px-6 text-[17px] font-semibold text-ink hover:bg-soft md:min-h-[52px] md:text-[16.5px]">
            {showRows ? "Hide the list" : "Show me each one"}
          </button>
        )}
      </div>
    </section>
  );
}
