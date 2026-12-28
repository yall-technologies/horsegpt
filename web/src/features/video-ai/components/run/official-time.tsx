"use client";
import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui/button";
import { Field, FormNote, TextInput } from "@/components/care/fields";
import { formatMs, parseTime } from "@/lib/tools/runs";
import { longDate } from "@/lib/care-dates";
import { setOfficialAction, type OfficialChoice } from "../../actions/set-official";
import type { OfficialMatch } from "../../domain/run-types";

type Props = { logId: string; officialMs: number | null; matches: OfficialMatch[] };

/** The rider sets the official time: from a result, typed, or taken off. */
export function OfficialTime({ logId, officialMs, matches }: Props) {
  const id = useId();
  const router = useRouter();
  const [text, setText] = useState("");
  const [note, setNote] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, start] = useTransition();

  function send(pick: OfficialChoice) {
    setNote(null);
    start(async () => {
      const r = await setOfficialAction(logId, pick);
      if (!r.ok) { setNote({ ok: false, message: r.error }); return; }
      setText("");
      setNote({ ok: true, message: pick.from === "none" ? "The official time is taken off." : "The official time is on this run." });
      router.refresh();
    });
  }
  function typed(e: React.FormEvent) {
    e.preventDefault();
    const ms = parseTime(text);
    if (ms === null) setNote({ ok: false, message: "Type the time in seconds, like 17.342." });
    else send({ from: "typed", ms });
  }

  return (
    <div className="grid gap-3">
      <h3 className="text-[17px]">Official time</h3>
      <p className="text-muted">{officialMs === null ? "No official time on this run." : `Now: ${formatMs(officialMs)}.`} The official time counts over the time from the video.</p>
      {matches.length > 0 && (
        <ul className="grid gap-2" aria-label="Results that may be this run">
          {matches.map((m) => (
            <li key={m.result_id}>
              <button type="button" disabled={busy} onClick={() => send({ from: m.from_kind, result: m.result_id })}
                className="flex min-h-11 w-full flex-wrap items-center gap-x-3 rounded-[12px] border border-line bg-card px-3 py-2 text-left hover:bg-soft">
                <span className="font-bold tabular-nums">{formatMs(m.official_ms)}</span>
                <span>{[m.event_name, m.class_name].filter(Boolean).join(", ") || (m.from_kind === "saved_result" ? "A result you saved" : "A show result")}</span>
                <span className="text-muted">{longDate(m.run_on)}</span>
                <span className="ml-auto font-semibold text-teal">Use this</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={typed} className="flex flex-wrap items-end gap-2">
        <Field label="Type the official time, in seconds" htmlFor={id}>
          <TextInput id={id} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder="17.342" required />
        </Field>
        <Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving…" : "Save time"}</Button>
        {officialMs !== null && <Button variant="ghost" disabled={busy} onClick={() => send({ from: "none" })}>Take it off</Button>}
      </form>
      <FormNote result={note} />
    </div>
  );
}
