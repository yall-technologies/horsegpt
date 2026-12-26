"use client";
import { Button } from "@core/ui/button";

const START = 2;
const TEXT_MAX = 80;
export type PollDraft = { answers: string[]; days: number };

/** The answers of a poll being written, and how many days it stays open. */
export function PollField({ poll, onChange, most, days }: { poll: PollDraft | null; onChange: (p: PollDraft | null) => void; most: number; days: number }) {
  if (!poll) return <Button size="sm" icon="plus" className="justify-self-start" onClick={() => onChange({ answers: Array<string>(START).fill(""), days: 1 })}>Add a poll</Button>;
  const set = (i: number, text: string) => onChange({ ...poll, answers: poll.answers.map((a, n) => (n === i ? text : a)) });
  return (
    <fieldset className="grid gap-2 rounded-[14px] border border-line p-3.5">
      <legend className="px-1 font-semibold">Poll</legend>
      {poll.answers.map((a, i) => <input key={i} value={a} onChange={(e) => set(i, e.target.value)} maxLength={TEXT_MAX} aria-label={`Answer ${i + 1}`} placeholder={`Answer ${i + 1}`} className="input min-h-12" />)}
      <div className="field">
        <label htmlFor="poll-days">Open for how many days</label>
        <input id="poll-days" type="number" min={1} max={days} value={poll.days} onChange={(e) => onChange({ ...poll, days: Number(e.target.value) })} className="input min-h-12 max-w-28" />
      </div>
      <div className="flex flex-wrap gap-2">
        {poll.answers.length < most && <Button size="sm" icon="plus" onClick={() => onChange({ ...poll, answers: [...poll.answers, ""] })}>Another answer</Button>}
        <Button size="sm" variant="ghost" onClick={() => onChange(null)}>Take the poll off</Button>
      </div>
    </fieldset>
  );
}
