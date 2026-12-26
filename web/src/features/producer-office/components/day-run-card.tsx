"use client";
import { NO_TIME, fmtTime, parseTime } from "@/lib/producer-core";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { shownRun } from "../domain/day-input";
import { withPenalty } from "../domain/day-penalty";
import type { Local, ScoreRun } from "../domain/day-run";

export type RunCardProps = {
  run: ScoreRun; mode: "time" | "score"; judges: number; next: boolean; penalty: number; taps: number;
  values: Record<string, string>; local: Record<string, Local>; inputs: Record<string, HTMLInputElement | null>;
  onType: (key: string, v: string) => void; onTaps: (n: number) => void; onSave: () => void; onCode: (code: string) => void;
};

const STATE = { sending: "Sending…", queued: "Kept on phone:", saved: "Saved:", error: "" } as const;

export function DayRunCard({ run, mode, judges, next, penalty, taps, values, local, inputs, onType, onTaps, onSave, onCode }: RunCardProps) {
  const judged = judges > 1;
  const nos = Array.from({ length: judges }, (_, i) => i + 1);
  const own = local[`${run.entryId}:0`];
  const s = own ?? run.saved;
  const errors = [own, ...nos.map((j) => local[`${run.entryId}:${j}`])].filter((l) => l?.state === "error" && l.message);
  const judgeScore = (j: number) => { const l = local[`${run.entryId}:${j}`]; return l && l.state !== "error" ? l.score : run.judgeScores[j] ?? null; };
  const inCount = nos.filter((j) => judgeScore(j) != null).length;
  const keys = judged ? nos.map((j) => `${run.entryId}:${j}`) : [run.entryId];
  const typed = judged ? null : parseTime(values[run.entryId] ?? "");

  return (
    <li className={cx("grid gap-2 rounded-[16px] border bg-card p-3 md:p-4", s && own?.state !== "error" ? "border-[#B9D8BF]" : "border-line", next && "ring-2 ring-teal")}>
      {run.dragBefore && <p className="text-[14px] font-semibold text-gold-ink">Drag before this run</p>}
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[22px] font-bold num">#{run.draw}</span>
        {run.back && <span className="text-[15px] text-muted">Back <span className="num font-semibold text-ink">{run.back}</span></span>}
        <span className="min-w-0 flex-1 font-semibold long-text">{run.rider} on {run.horse}</span>
        <span className="text-[15px]" data-testid={`saved-${run.draw}`}>
          {s ? <>{own ? STATE[own.state] : "Saved:"} <strong className="num">{shownRun(s)}</strong></>
            : judged && inCount ? <><span>Judges in:</span> <strong className="num">{inCount}/{judges}</strong></> : <span className="text-muted">No run yet</span>}
        </span>
      </div>
      {errors.map((l, i) => <p key={i} role="alert" className="rounded-[10px] border border-[#E7B8B1] bg-error-soft px-3 py-1.5 text-[15px] font-semibold">{l?.message}</p>)}
      <div className="flex flex-wrap items-end gap-2">
        {keys.map((k, i) => {
          const saved = judged ? judgeScore(i + 1) : null;
          return (
            <div key={k} className={cx("grid flex-1 gap-1", judged ? "min-w-[6.5rem]" : "min-w-[9rem]")}>
              <label htmlFor={`t-${k}`} className="text-[14px] text-muted">
                {judged ? <>Judge {i + 1}<span className="sr-only"> score for draw {run.draw}</span>{saved != null && <strong className="num text-ink">: {saved}</strong>}</> : <>{mode === "time" ? "Time" : "Score"} for draw {run.draw}</>}
              </label>
              <input id={`t-${k}`} ref={(el) => { inputs[k] = el; }} inputMode="decimal" autoComplete="off" enterKeyHint="next"
                value={values[k] ?? ""} onChange={(e) => onType(k, e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onSave(); } }}
                placeholder={judged ? (saved != null ? String(saved) : "72.5") : s ? shownRun(s) : mode === "time" ? "15.234" : "72.5"} className="input min-h-14 text-[22px] font-bold num" />
            </div>
          );
        })}
        <Button variant="primary" onClick={onSave}>Save<span className="sr-only"> draw {run.draw}</span></Button>
      </div>
      {!judged && mode === "time" && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => onTaps(taps + 1)}>+{penalty} seconds<span className="sr-only"> for draw {run.draw}</span></Button>
          {taps > 0 && (
            <>
              <p className="text-[15px] font-semibold"><span>Penalties added:</span> <span className="num">{taps} (+{taps * penalty} s)</span>
                {typed != null && <> <span>Saves as</span> <span className="num">{fmtTime(withPenalty(typed, taps, penalty))}</span></>}</p>
              <Button size="sm" variant="ghost" onClick={() => onTaps(taps - 1)}>Remove one<span className="sr-only"> penalty for draw {run.draw}</span></Button>
            </>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2" role="group" aria-label={`No-time codes for draw ${run.draw}`}>
        {NO_TIME.filter(([c]) => ["NT", "DQ", "NS"].includes(c)).map(([c, word]) => (
          <Button key={c} size="sm" variant="secondary" onClick={() => onCode(c)}>{c}<span className="sr-only">: {word.toLowerCase()} for draw {run.draw}</span></Button>
        ))}
      </div>
    </li>
  );
}
