"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { Field, Select, TextArea } from "@/components/care/fields";
import { clockTime, parseDrawOrder, type DrawOrder } from "../../domain/draw-order";
import { cutClipsAction } from "../../actions/admin-clips-cut";
import { ReasonForm } from "./reason-form";

/** Paste a draw order, look it over, then cut the clips. */
export function ClipsCutForm({ sources }: { sources: { id: string; name: string }[] }) {
  const [source, setSource] = useState("");
  const [list, setList] = useState("");
  const [seen, setSeen] = useState<DrawOrder | null>(null);
  const ready = Boolean(source && seen && seen.rows.length && !seen.errors.length);
  return (
    <div className="grid gap-4">
      <Field label="Event video" htmlFor="cut-source">
        <Select id="cut-source" value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">Pick the event</option>
          {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
      </Field>
      <Field label="Draw order" htmlFor="cut-list" hint="One run on each line: draw number, horse, rider, start time. The time is seconds, 1:15 or 1:02:15. A finish time can go last.">
        <TextArea id="cut-list" rows={10} value={list} onChange={(e) => { setList(e.target.value); setSeen(null); }} placeholder="1, Sample Comet, Sample Rider, 1:15" />
      </Field>
      <Button className="justify-self-start" disabled={!list.trim()} onClick={() => setSeen(parseDrawOrder(list))}>Look it over</Button>
      <div aria-live="polite" className="grid gap-3">
        {seen && seen.errors.length > 0 && (
          <div role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">
            <p className="font-semibold">Fix these lines first.</p>
            <ul>{seen.errors.map((e) => <li key={`${e.line}-${e.message}`}>{e.line ? `Line ${e.line}: ` : ""}{e.message}</li>)}</ul>
          </div>
        )}
        {seen && !seen.errors.length && !seen.rows.length && <p>No runs found in that list.</p>}
        {seen && seen.rows.length > 0 && (
          <>
            <p className="font-semibold">{seen.rows.length === 1 ? "1 run read." : `${seen.rows.length} runs read.`}</p>
            <ul className="grid max-h-80 gap-1 overflow-y-auto rounded-[12px] border border-line p-3 text-[15px]" tabIndex={0} aria-label="Runs read from the list">
              {seen.rows.map((r) => (
                <li key={r.draw_no} className="long-text">{r.draw_no}. {r.horse || "No horse named"}, {r.rider || "no rider named"}, at {clockTime(r.start_s)}{r.end_s === undefined ? "" : ` to ${clockTime(r.end_s)}`}</li>
              ))}
            </ul>
          </>
        )}
      </div>
      {ready ? (
        <ReasonForm action={cutClipsAction} hidden={{ source, list }} done="The clips are cut. Clips somebody already claimed were left as they were." buttons={[{ label: "Cut the clips" }]} />
      ) : <p className="text-[15px] text-muted">Pick the event and look the list over to cut the clips.</p>}
    </div>
  );
}
